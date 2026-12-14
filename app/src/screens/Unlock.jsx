import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp, useBlockBack } from '../App.jsx'
import { itemLabel, itemName } from '../lib/itemName.js'
import { BrandLogo, Header, Icon, Notice } from '../components/ui.jsx'
import { ChunkyButton, ChunkyCard, DibSays } from '../components/chunky.jsx'
import { Dib } from '../components/Dib.jsx'
import { classify } from '../lib/errors.js'
import { getGoal, savedNim, unlockRunning, updateGoal } from '../lib/goals.js'
import { txOutcome } from '../lib/nimiq.js'
import { STEPS } from '../lib/unlockStage.js'
import { DONE, STEP_OF } from '../lib/unlock.js'
import { getUnlockState, sendUnlockStep, settleGoal } from '../lib/unlockFlow.js'
import { markUnlockStep } from '../lib/unlockSession.js'
import { MIN_NEW_STAKER_NIM, toNim } from '../lib/config.js'
import { fmtNim } from '../lib/format.js'
import { leftText, readyTimeText, ReleaseClock, useStableReadyAt } from '../components/ReleaseClock.jsx'
import { UnlockTimer, usePageVisible } from '../components/UnlockTimer.jsx'
import { goalBrand } from './Home.jsx'
import { track } from '../lib/stats.js'
import { BLOCK_MS, clockOf, earliestStepBlockOf, releaseIfStartedNow } from '../lib/release.js'
import { UnlockGapBand } from '../components/CardToday.jsx'
import { SwitchPausedNotice, useSwitchGate } from '../components/SwitchPool.jsx'

const LABELS = { deactivate: 'unlock_s1', retire: 'unlock_s2', remove: 'unlock_s3' }
// The intro's first sentence, shown coral in Dib's bubble when the intro starts with it (the withdraw intro does not).
const STEP_PREFIX = { en: 'Three steps.', fr: 'Trois étapes.', es: 'Tres pasos.' }
// While the page is open the chain is read again this often (release switch, no reload).
const WATCH_MS = 30_000
const EXPLORER = 'https://nimiq.watch/#'

const hashOf = (tx) => (typeof tx === 'string' ? tx : tx?.hash || tx?.transactionHash || '')
const isCancel = (e) => e?.error?.type === 'PERMISSION_DENIED' || e?.type === 'PERMISSION_DENIED'
// "14:05" today, "9 Nov, 14:05" another day.
const whenText = (iso, lang) => {
  const d = new Date(iso)
  const today = d.toDateString() === new Date().toDateString()
  return new Intl.DateTimeFormat(lang, today ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)
}

// The step always comes from getUnlockState (lib/unlockFlow.js): a fresh chain read on open, on return to the
// page, every 30 s and after each send. Nothing saved locally can lock or skip a step; hashes are display only.
// mode 'withdraw': same three steps, but the goal ends 'withdrawn' (NIM back in the wallet, no card).
export default function Unlock({ goalId, mode: modeParam }) {
  const { t, lang, address, refreshBalance, back, reset, toast, refreshing } = useApp()
  const gate = useSwitchGate(address) // Switch pool (v1.9): unlocking is paused while a switch (or recovery) is on
  const [goal, setGoal] = useState(() => getGoal(address, goalId))
  const mode = modeParam || goal?.unlockMode || 'card'
  const withdraw = mode === 'withdraw'
  const [us, setUs] = useState(undefined) // getUnlockState result; undefined: not read yet
  const [rpcDown, setRpcDown] = useState(false)
  const [busy, setBusy] = useState(null) // null | 'sending' (Nimiq Pay open) | 'checking' (waiting for the tx outcome)
  const [notice, setNotice] = useState(null) // { kind: 'early' | 'refused' | 'unseen' | 'moved' | 'wallet' | 'error', ... }
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const gateRef = useRef(gate.paused) // the latest paused flag for check() without re-creating it
  gateRef.current = gate.paused || gate.loading // while the gate is still reading, settle stays paused (recovery race)

  const check = useCallback(async () => {
    const g0 = getGoal(address, goalId)
    if (!g0) return null
    let read
    try { read = await getUnlockState(g0, address) } catch { if (alive.current) setRpcDown(true); return null }
    if (!alive.current) return null
    setRpcDown(false)
    setUs(read)
    // During a switch the chain state is not this goal's unlock: never settle it, or a reached goal would be flipped.
    const { goal: g, outcome } = settleGoal(address, getGoal(address, goalId), read, { paused: gateRef.current })
    if (outcome) {
      markUnlockStep() // the last step confirmed on the chain: keep the welcome-back banner down
      track('unlock_step', { goalId: g.id, step: 'remove', mode: outcome === 'withdrawn' ? 'withdraw' : 'card' })
      refreshBalance()
      if (outcome === 'withdrawn') { toast(t('withdraw_done', { nim: fmtNim(savedNim(g0), lang) })); reset('home') } else reset('goal', { goalId: g.id })
      return read
    }
    setGoal(g)
    return read
  }, [address, goalId]) // eslint-disable-line react-hooks/exhaustive-deps

  const visible = usePageVisible()
  useEffect(() => {
    if (!visible || busy) return undefined
    check()
    const id = setInterval(check, WATCH_MS)
    return () => clearInterval(id)
  }, [check, visible, busy])
  // One extra read just after the estimated release, so the switch does not wait for the next 30 s read.
  const relAt = us?.state === 'waiting' ? us.releaseAt : null
  useEffect(() => {
    if (!visible || relAt == null) return undefined
    const ms = relAt - Date.now() + 2000
    if (ms <= 0 || ms > WATCH_MS) return undefined
    const id = setTimeout(check, ms)
    return () => clearTimeout(id)
  }, [check, relAt, visible])

  useBlockBack(busy === 'sending') // Android back waits while Nimiq Pay has the unlock step open

  // The release time shown on the timer card, the notice and the step button: one value for all three.
  const readyAt = useStableReadyAt(us?.releaseAt ?? null)

  // A ready goal's unlock is done (its NIM is back): no step here, the goal screen has Get my card.
  const isReady = goal?.status === 'ready'
  useEffect(() => { if (isReady) reset('goal', { goalId }) }, [isReady, goalId]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!goal) return null
  const amount = savedNim(goal)
  // One unlock at a time (card or withdraw): while another goal's unlock runs, the chain's inactive NIM is that
  // goal's, so this goal shows no step and sends nothing.
  const otherRelease = goal.status === 'saving' ? unlockRunning(address, goal.id) : null
  const state = otherRelease || isReady ? null : us?.state ?? null
  const current = state ? STEP_OF[state] : null
  const done = state ? DONE[state] : []
  const waiting = state === 'waiting'
  // Checks before step 1 of a withdraw: one release at a time, and the rest staked stays 0 or >= 100 NIM.
  const first = current === 'deactivate'
  const rest = us ? toNim(us.active) - amount : null
  // The chain holds less than this goal says on top of the other goals (or no staker), or this goal already finished
  // an unlock: the ledger and the stake disagree, send nothing.
  const mismatch = first && Boolean(us?.short || us?.finished)
  const underMin = withdraw && first && !mismatch && rest != null && rest > 0 && rest < MIN_NEW_STAKER_NIM
  // Switch pool (v1.9): while a switch (or recovery) is on, every unlock step is paused.
  const blocked = Boolean(otherRelease) || mismatch || underMin || gate.paused
  const relKnown = us?.releaseBlock != null
  const step1 = goal.unlockSteps.find((x) => x.step === 'deactivate')
  const startMs = step1 ? Date.parse(step1.at) : relKnown ? us.releaseAt - (us.releaseBlock - earliestStepBlockOf(us.inactiveFrom)) * BLOCK_MS : null
  // Before step 1 is sent and with no release known, estimate when the NIM would be released if step 1 went now, from
  // the chain's block height (us.block, already read). A demo wallet or a failed read leaves it null: plain text stays.
  const estReleaseAt = !step1 && readyAt == null && us?.block > 0 ? releaseIfStartedNow(us.block) : null
  const earlyText = (at) => {
    const clock = clockOf(at - Date.now())
    return clock.due ? `${t('err_UNL_NOT_RELEASED_title')}. ${t('stake_release_due')}.` : t('err_UNL_NOT_RELEASED_when', { time: readyTimeText(at, lang), duration: leftText(t, clock) })
  }

  const run = async () => {
    const step = current
    if (!step || blocked || busy || waiting || getGoal(address, goal.id)?.status === 'ready') return
    setNotice(null)
    setBusy('sending')
    let sent
    try {
      // Re-reads the chain first: Nimiq Pay opens only if this step is allowed right now.
      sent = await sendUnlockStep(goal, address, step)
    } catch (e) {
      setBusy(null)
      if (e?.gate) {
        const now = e.gate.us
        setUs(now)
        setNotice(now?.state === 'waiting' ? { kind: 'early', at: now.releaseAt } : { kind: 'moved' })
      } else if (isCancel(e)) {
        classify(e, 'unlock')
        toast(t('err_DEP_CANCELLED_toast'))
      } else {
        const key = classify(e, 'unlock')
        setNotice(key === 'UNL_WALLET_PENDING' ? { kind: 'wallet' } : { kind: 'error', key })
      }
      check()
      return
    }
    markUnlockStep() // a step was just sent: keep the welcome-back banner down for this launch
    const g = updateGoal(address, goal.id, { status: 'unlocking', ...(withdraw ? { unlockMode: 'withdraw' } : {}) })
    if (g) setGoal(g)
    // A hash is not a success: wait for the tx on the chain and read its executionResult.
    setBusy('checking')
    const hash = hashOf(sent.tx)
    const outcome = await txOutcome(hash, { isCancelled: () => !alive.current })
    if (!alive.current) return
    if (outcome === 'ok') {
      const cur = getGoal(address, goal.id)
      const steps = [...(cur?.unlockSteps || []).filter((x) => x.step !== step), { step, tx: hash, at: new Date().toISOString() }]
      setGoal(updateGoal(address, goal.id, { unlockSteps: steps }) || cur)
      if (step !== 'remove') track('unlock_step', { goalId: goal.id, step, mode: withdraw ? 'withdraw' : 'card' })
    } else if (outcome === 'refused') {
      setNotice({ kind: 'refused', step })
    } else if (outcome === 'unknown') {
      setNotice({ kind: 'unseen', step })
    }
    setBusy(null)
    check()
  }

  const stepN = (s) => STEPS.indexOf(s) + 1
  const n = notice
  // Dib's bubble: in the waiting state the wait line (release time left), otherwise the intro with its coral first
  // sentence. The intro and the wait line are the exact strings shown before, display only.
  const introStr = t(withdraw ? 'withdraw_intro' : 'unlock_intro')
  const prefix = STEP_PREFIX[lang]
  const introNode = prefix && introStr.startsWith(prefix) ? <><b>{prefix}</b>{introStr.slice(prefix.length)}</> : introStr
  const dibText = waiting && us ? t('unl_row_wait', { left: leftText(t, clockOf(us.releaseAt - Date.now())) }) : introNode
  return (
    <>
      <Header onBack={back} />
      <main className={`screen${current ? ' gd-has-bar' : ''}`}>
        <h2 className="title unl2-h1">{t(withdraw ? 'withdraw_title' : 'unlock_title')}</h2>
        {!otherRelease && relKnown && startMs != null && <UnlockTimer brand={goalBrand(goal)} startMs={startMs} releaseMs={readyAt} released={state === 'ready'} />}
        <DibSays className="unl2-dib" layout="side" size={64} art={<Dib pose="stash" size={64} />} text={dibText} />
        <ChunkyCard as="section" className="unl2-card">
          <div className="unl2-head">
            <BrandLogo brand={goalBrand(goal)} />
            <div className="unl2-head-tx">
              <div className="unl2-head-item">{itemLabel(t, goal)}</div>
              <div className="unl2-head-sub">{t('unl_to_unlock', { n: fmtNim(amount, lang) })}</div>
            </div>
          </div>
          <div className="unl2-path">
            {STEPS.map((s, i) => {
              const isDone = done.includes(s)
              const isNext = s === current
              const wait = isNext && waiting
              // Node state from the chain read (done / current / later): never a local flag, so it is right after each
              // confirmation and after reopening mid-unlock.
              const ns = isDone ? 'done' : isNext ? 'current' : 'later'
              const rec = isDone ? goal.unlockSteps.find((x) => x.step === s) : null
              const hash = rec && typeof rec.tx === 'string' ? rec.tx : ''
              return (
                <div key={s} className={`unl2-step is-${ns}${isNext && busy === 'checking' ? ' is-pending' : ''}`}>
                  <div className="unl2-node-col"><span className="unl2-node">{isDone ? <Icon name="check" size={22} stroke={3} /> : i + 1}</span></div>
                  <div className="unl2-step-tx">
                    <span className="unl2-step-t">{t(LABELS[s])}</span>
                    <span className="unl2-step-sub">
                      {isDone
                        ? <>{rec?.at ? t('unl_row_done_at', { time: whenText(rec.at, lang) }) : t('unl_row_done')}
                            {hash && <> · <a href={`${EXPLORER}${hash}`} target="_blank" rel="noopener noreferrer">{t('hist_view_tx')}</a></>}</>
                        : wait ? t('unl_row_wait', { left: leftText(t, clockOf(us.releaseAt - Date.now())) })
                        : isNext ? t(busy === 'checking' ? 'unl_row_checking' : 'unl_row_now')
                        : s === 'remove' ? t('unl_row_after_step2')
                        : readyAt != null ? t('unl_row_after_release', { time: readyTimeText(readyAt, lang) })
                        : estReleaseAt != null ? t('unl_row_after_release', { time: readyTimeText(estReleaseAt, lang) })
                        : t('unl_row_after_release_plain')}
                    </span>
                  </div>
                </div>
              )
            })}
            {!withdraw && (
              <div className={`unl2-step is-card${goal.status === 'redeemed' ? ' is-bought' : ''}`}>
                <div className="unl2-node-col"><span className="unl2-node">{goal.status === 'redeemed' ? <Icon name="check" size={22} stroke={3} /> : <Icon name="gift" size={20} stroke={2.4} />}</span></div>
                <div className="unl2-step-tx">
                  <span className="unl2-step-t">{t('unl_step_card')}</span>
                  <span className="unl2-step-sub">{t('unl_step_card_sub')}</span>
                </div>
              </div>
            )}
          </div>
        </ChunkyCard>
        {!withdraw && !otherRelease && current && !done.includes('deactivate') && (
          <>
            <h3 className="unl2-sec-h">{t('unl_changes_title')}</h3>
            <ChunkyCard className="unl2-changes">
              <div className="unl2-change"><span className="unl2-change-ic butter"><Icon name="chart" size={18} stroke={2.2} /></span><span>{t('unl_change_earning')}</span></div>
              <div className="unl2-change"><span className="unl2-change-ic mint"><Icon name="wallet" size={18} stroke={2.2} /></span><span>{readyAt != null ? t('unl_change_back', { time: readyTimeText(readyAt, lang) }) : t('unl_change_back_plain')}</span></div>
              <div className="unl2-change"><span className="unl2-change-ic coral"><Icon name="gift" size={18} stroke={2.2} /></span><span>{t('unl_change_card')}</span></div>
            </ChunkyCard>
          </>
        )}
        {!withdraw && current === 'deactivate' && !done.includes('deactivate') && (
          <UnlockGapBand goal={goal} onAdd={(gap) => reset('goal', { goalId: goal.id, mode: 'add', amount: gap, topUp: true })} />
        )}
        {otherRelease && (
          <Notice tone="info" title={t('unlock_busy_title', { name: itemName(t, otherRelease, { title: true }) })} sub={t('unlock_busy_sub')} safe={t('safe_nimSafe')}
            actions={[{ label: t('unlock_busy_action'), onClick: () => reset('goal', { goalId: otherRelease.id }) }]} />
        )}
        {gate.paused && !otherRelease && <SwitchPausedNotice gate={gate} which="unlock" />}
        {!otherRelease && mismatch && <div className="band-warn">{t(withdraw ? 'withdraw_mismatch' : 'unl_no_stake')}</div>}
        {!otherRelease && underMin && (
          <div className="band-warn">
            {t('withdraw_under_min', { rest: fmtNim(rest, lang) })}
            <button type="button" className="nbtn pri" style={{ display: 'block', marginTop: 8 }} onClick={back}>{t('withdraw_move_action')}</button>
          </div>
        )}
        {rpcDown && (
          <Notice tone="info" title={t('err_NET_RPC_DOWN_title')} sub={t('err_NET_RPC_DOWN_sub')} actions={[{ label: t('err_NET_RPC_DOWN_action'), onClick: check }]} />
        )}
        {busy === 'checking' && <Notice tone="wait" title={t('unl_checking_title', { n: stepN(current || 'remove') })} sub={t('unl_checking_sub')} />}
        {n?.kind === 'early' && (
          <Notice tone="info" title={t('err_UNL_NOT_RELEASED_title')} sub={earlyText(n.at)} safe={t('safe_nothingSent')} />
        )}
        {n?.kind === 'refused' && (
          <Notice tone="info" title={t('unl_refused_title', { n: stepN(n.step) })}
            sub={`${t('unl_refused_chain')} ${t(n.step === 'retire' ? 'unl_refused_reason_release' : 'unl_refused_reason')}`} safe={t('safe_nimSafe')} />
        )}
        {n?.kind === 'unseen' && (
          <Notice tone="info" title={t('unl_unseen_title', { n: stepN(n.step) })} sub={t('unl_unseen_sub')} safe={t('safe_nimSafe')} />
        )}
        {n?.kind === 'moved' && <Notice tone="info" title={t('unl_moved_title')} sub={t('unl_moved_sub')} safe={t('safe_nothingSent')} />}
        {n?.kind === 'wallet' && (
          <Notice tone="info" title={t('err_UNL_WALLET_PENDING_title')} sub={t('err_UNL_WALLET_PENDING_sub')} safe={t('safe_nimSafe')}
            actions={[{ label: t('err_NET_RPC_DOWN_action'), onClick: () => { setNotice(null); check() } }]} />
        )}
        {n?.kind === 'error' && (n.key === 'UNL_NOT_RELEASED'
          ? <Notice tone="info" title={t('err_UNL_NOT_RELEASED_title')} sub={t('unlock_wait')} safe={t('err_UNL_VALIDATOR_JAILED_safe')} />
          : <Notice tone="info" title={t('err_GENERIC_title')} sub={t('err_GENERIC_sub')} safe={t('safe_nothingSent')} />)}
        {!n && !blocked && !busy && !relKnown && us && <p className="small">{t('unlock_wait')}</p>}
        {current === 'retire' && !relKnown && us && <section className="card unstake"><ReleaseClock goal={goal} chainAt={null} retired={false} /></section>}
      </main>
      {/* Dibs 2.0 part 17: the step button in a fixed bottom bar (reusing the Goal details bar, so the toast lifts above
          it). Same label per state, same disabled expression and onClick as before; only the element changed. */}
      {current && (
        <div className="gd-bar">
          <ChunkyButton variant="primary" size={56} className="gd-bar-btn" disabled={Boolean(busy) || !us || blocked || waiting || refreshing} onClick={run}>
            {waiting && readyAt != null ? t('unl_retire_btn') : t('unlock_go', { n: stepN(current) })}
          </ChunkyButton>
        </div>
      )}
    </>
  )
}
