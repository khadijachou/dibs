import { useApp } from '../App.jsx'
import { goalPace, goalState } from './GoalStatus.jsx'
import { goalBrand } from '../screens/Home.jsx'
import { progress } from '../lib/goals.js'
import { detailText } from '../lib/itemName.js'
import { fmtNim } from '../lib/format.js'
import { fmtFiatValue } from '../lib/fiatValue.js'
import { BrandLogo, Icon, useFiat } from './ui.jsx'
import { ChunkyCard, ProgressTrack } from './chunky.jsx'
import { planOf } from '../lib/pace.js'
import { nextUpGoal } from '../lib/goalOrder.js'

// Savings tab: This week, over every active goal. What to add this week across saving goals to stay on track, how
// many are on track / behind / late, and Next up: a goal ready to buy, then one at 100% waiting to unlock, then the
// saving goal closest to done (unlocking goals have their own card on this page). Display only.
export const goalShortName = (t, g) => `${goalBrand(g).name} ${detailText(t, g, { short: true })}`

// v1.2.3: the same order as Home (rankGoals), so the two never disagree. The first ranked goal that is not unlocking
// (unlocking goals keep their own card on this page); its kind is read from goalState, so the texts are unchanged.
// Consequence: a goal behind plan now comes before an on-track goal that is closer to 100%.
function nextUp(goals) {
  const g = nextUpGoal(goals, Date.now())
  if (!g) return null
  const state = goalState(g)
  return { goal: g, kind: state === 'ready' ? 'ready' : state === 'reached' ? 'reached' : 'close' }
}

export default function WeekCard({ goals }) {
  const { t, lang, go } = useApp()
  const fiat = useFiat() // the Currency choice value, same path as the header pill; null without a live rate
  const saving = goals.map((g) => ({ g, pace: goalPace(g) })).filter((x) => x.pace)
  const next = nextUp(goals)
  if (!saving.length && !next) return null
  const toAdd = saving.reduce((s, x) => s + (x.pace.plan.pace.kind === 'ahead' ? 0 : Math.ceil(x.pace.plan.pace.amount || 0)), 0)
  const count = (tone) => saving.filter((x) => x.pace.tone === tone).length
  // The Add button opens the goal furthest behind, with what it needs this week.
  const first = saving.filter((x) => x.pace.plan.pace.kind !== 'ahead')
    .sort((a, b) => b.pace.lagWeeks - a.pace.lagWeeks || (b.pace.plan.pace.amount || 0) - (a.pace.plan.pace.amount || 0))[0]
  const item = next ? goalShortName(t, next.goal) : ''
  const nextText = !next ? null
    : next.kind === 'ready' ? t('next_ready', { item })
    : next.kind === 'reached' ? t('next_reached', { item })
    : t('next_close', { item, pct: Math.round(progress(next.goal) * 100) })
  // Next up second line: "{amount} NIM to go", plus the value in the Currency choice when there is a live rate
  // (same amount, same path as the header pill, so they match). Display only.
  const nextRemaining = next?.kind === 'close' ? planOf(next.goal).remaining : null
  const nextLeftFiat = nextRemaining != null ? fmtFiatValue(nextRemaining, fiat, lang) : null
  const nextLeft = nextRemaining == null ? null
    : nextLeftFiat ? t('next_close_left_fiat', { amount: fmtNim(nextRemaining, lang), fiat: nextLeftFiat })
    : t('next_close_left', { amount: fmtNim(nextRemaining, lang) })
  const pills = count('on') + count('behind') + count('late')
  return (
    <section className="sv-wk">
      {/* Section header outside the card (the screen has no goals count to show on the right). */}
      <div className="gd-sec"><h3>{t('week_title')}</h3></div>
      <ChunkyCard className="sv-wk-card">
        {saving.length > 0 && (
          <div className="sv-wk-top">
            <span className="sv-wk-tile" aria-hidden="true"><Icon name="flag" size={20} /></span>
            <div className="sv-wk-main">
              <div className="sv-wk-status">
                {toAdd > 0 ? <><b>{fmtNim(toAdd, lang)} NIM</b><span>{t('week_add')}</span></> : <b className="ahead">{t('week_ahead')}</b>}
              </div>
              {pills > 0 && (
                <div className="sv-wk-pills">
                  {count('on') > 0 && <span className="sv-pill on"><i aria-hidden="true" />{t('week_on', { n: count('on') })}</span>}
                  {count('behind') > 0 && <span className="sv-pill behind"><i aria-hidden="true" />{t('week_behind', { n: count('behind') })}</span>}
                  {count('late') > 0 && <span className="sv-pill late"><i aria-hidden="true" />{t('week_late', { n: count('late') })}</span>}
                </div>
              )}
            </div>
            {first && toAdd > 0 && (
              <button type="button" className="btn wk-btn" onClick={() => go('goal', { goalId: first.g.id, mode: 'add', amount: Math.max(1, Math.ceil(first.pace.plan.pace.amount)) })}>
                {t('week_add_to', { brand: goalBrand(first.g).name })}
              </button>
            )}
          </div>
        )}
        {nextText && (
          <button type="button" className="sv-wk-next" onClick={() => go('goal', { goalId: next.goal.id, mode: 'details' })}>
            <span className="sv-wk-next-logo" aria-hidden="true"><BrandLogo brand={goalBrand(next.goal)} /></span>
            <span className="sv-wk-next-tx">
              <small>{t('week_next')}</small>
              <span className="sv-wk-next-line">{nextText}</span>
              <ProgressTrack className="sv-wk-next-bar" percent={Math.round(progress(next.goal) * 100)} />
              {nextLeft && <span className="sv-wk-left">{nextLeft}</span>}
            </span>
            <Icon name="chevron" size={18} />
          </button>
        )}
      </ChunkyCard>
    </section>
  )
}
