import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { savedNim } from '../lib/goals.js'
import { getStaker } from '../lib/nimiq.js'
import { fmtDate, fmtEarned, fmtNim } from '../lib/format.js'
import { planOf } from '../lib/pace.js'
import { savedSwitchNow } from '../lib/poolSwitch.js'
import { chainReleaseAt, ReleaseClock } from './ReleaseClock.jsx'

// Where a goal is, from the ledger it already has (no new storage):
// saving -> reached (100%, not unlocking yet) -> unlocking (waiting for release) -> ready (released, can buy) -> bought,
// or unlocking -> withdrawn.
export function goalState(goal) {
  if (goal.status === 'redeemed') return 'bought'
  if (goal.status === 'withdrawn') return 'withdrawn'
  if (goal.status === 'ready') return 'ready'
  if (goal.status === 'unlocking') return 'unlocking'
  return savedNim(goal) >= goal.targetNim ? 'reached' : 'saving'
}

// The one status line under the amount on the goal card (Home) and the goal hero (Goal).
// earned: this goal's share of the rewards (Stake's figure), when known.
// ready: the goal's ready state (components/ReadyState.jsx useReady), which colours the line and its dot.
// partly: some of this device's goal NIM is not staked (a gap, lib/stakeGap.js). A saving or reached goal then says
// so and links to Savings; unlocking, ready, bought and withdrawn goals keep their own status.
export function GoalStatus({ goal, earned, ready = null, partly = false }) {
  const { t, lang, go } = useApp()
  const state = goalState(goal)
  // An unlocking goal keeps its release clock: "Released" only once the NIM is back.
  if (ready && state === 'ready') return <div className={`goal-status rs ready-${ready.kind}`}>{t(ready.kind === 'short' ? 'status_ready_add' : 'status_ready_buy')}</div>
  if (state === 'unlocking') return <div className="goal-status wait"><Releasing goal={goal} /></div>
  if (state === 'saving' && savedNim(goal) <= 0) return null // nothing staked yet
  // Switch pool (v1.9): the whole stake is moving to a new pool and earns nothing meanwhile. Muted, no green dot.
  if (savedSwitchNow() && (state === 'saving' || state === 'reached')) return <div className="goal-status moving">{t('sw_moving_status')}</div>
  if (partly && (state === 'saving' || state === 'reached')) {
    return (
      <button type="button" className="goal-status partly" onClick={(e) => { e.stopPropagation(); go('stake') }}>
        {t('status_partly')}{' ›'}
      </button>
    )
  }
  const text = {
    saving: earned > 0 ? t('home_earned_chip', { amount: fmtEarned(earned, lang) }) : t('status_saving'),
    reached: t('status_reached'),
    ready: t('status_ready'),
    bought: t('status_bought', { date: fmtDate(goal.payment?.at || goal.createdAt, lang) }),
    withdrawn: t('status_withdrawn'),
  }[state]
  return <div className={`goal-status ${state}`}>{text}</div>
}

// Pace of a saving goal for the status dot and the Details band: 'on' (on track or ahead), 'behind' (one week),
// 'late' (two weeks or more). null at 100 % or once the goal is past saving.
export function goalPace(goal, now = Date.now()) {
  if (!goal || goalState(goal) !== 'saving') return null
  const p = planOf(goal, now)
  const tone = p.pace.kind === 'late' ? 'late' : p.pace.kind === 'behind' ? 'behind' : 'on'
  return { tone, lagWeeks: p.lagWeeks, plan: p }
}

// The status dot: top right of the goal card on Home (pin), or at the start of the Details band (inline).
export function GoalDot({ goal, inline = false }) {
  const { t } = useApp()
  const pace = goalPace(goal)
  if (!pace) return null
  const label = pace.tone === 'on' ? t('dot_on')
    : pace.tone === 'behind' ? t('dot_behind_one')
    : t('dot_behind_other', { n: pace.lagWeeks })
  return <span className={`goal-dot ${pace.tone}${inline ? ' inline' : ' pin'}`} role="img" aria-label={label} />
}

// The dot's short visible label at the end of the date line on the Home goal card (v1.0.8), in the dot's colour.
// Hidden from screen readers: the dot's aria-label already says it. The " · " separator is part of the label, so
// Home's DateLine shows or hides both together.
export function GoalDotLabel({ goal }) {
  const { t } = useApp()
  const pace = goalPace(goal)
  if (!pace) return null
  const label = pace.tone === 'on' ? t('card_dot_on')
    : pace.tone === 'behind' ? t('card_dot_behind_one')
    : t('card_dot_behind_other', { n: pace.lagWeeks })
  return <span className={`t2-label ${pace.tone}`} aria-hidden="true">{' · '}{label}</span>
}

// The shared release clock, fed with the chain's estimate when it can be read (display only).
function Releasing({ goal }) {
  const { address } = useApp()
  const [chainAt, setChainAt] = useState(null)
  useEffect(() => {
    let live = true
    getStaker(address).then(chainReleaseAt).then((at) => { if (live) setChainAt(at) })
    return () => { live = false }
  }, [address])
  return <ReleaseClock goal={goal} chainAt={chainAt} />
}
