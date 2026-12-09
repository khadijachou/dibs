import { useApp } from '../App.jsx'
import { Icon, WeekDots, useFiat } from './ui.jsx'
import { fmtNim, fmtDate } from '../lib/format.js'
import { fmtFiatValue } from '../lib/fiatValue.js'
import { planOf } from '../lib/pace.js'
import { weekDots, weeksLeftFact, paceTone, isComplete, isCatchUp } from '../lib/weeklyPlan.js'

// v1.11 Weekly plan card, right after the hero on Goal details. Display only: planOf(goal) gives every number, no SDK,
// no storage. The Goal screen renders this only for a saving goal (hidden for unlocking, ready, bought, withdrawn).
// At 100 % the facts and the note are hidden and the card shows "Plan complete in N deposits".
//   canManage + onMove/onWithdraw/onDelete: the two small buttons, shown only at two or more weeks to catch up.
//   startUnlockBy: the v1.11.1 "Start unlocking by {date}" row (lib/startBy.js), null to hide it. Display only.
const NUMBERED_MAX = 12
const NBSP = String.fromCharCode(0xa0)

export default function WeeklyPlan({ goal, canManage = false, onMove, onWithdraw, onDelete, startUnlockBy = null }) {
  const { t, lang } = useApp()
  const fiat = useFiat()
  const p = planOf(goal)
  const { totalWeeks, weekly, weeksDone, weekIdx, lagWeeks, saved, pace } = p
  const kind = pace.kind
  const complete = isComplete(kind)
  const catchUp = isCatchUp(kind)
  const tone = paceTone(kind) // 'mint' | 'butter', never red
  const curWeek = Math.min(totalWeeks, weekIdx + 1)

  const headRight = complete ? t('wp_all_weeks', { n: totalWeeks }) : t('week_of', { n: curWeek, total: totalWeeks })
  const left = weeksLeftFact(p) // weeks left until the date, same count as the catch-up sentence; null hides the fact
  const fiatStr = fmtFiatValue(weekly, fiat, lang)

  const flagVal = catchUp ? t(lagWeeks === 1 ? 'wp_weeks_one' : 'wp_weeks_other', { n: lagWeeks })
    : kind === 'ahead' ? t('wp_ahead') : t('wp_on')
  const flagCap = catchUp ? t('wp_catch') : t('wp_pace')

  const amount = pace.amount != null ? fmtNim(pace.amount, lang) : ''
  const date = pace.date ? fmtDate(pace.date, lang) : ''
  const depositCount = goal.deposits.filter((d) => !d.kind).length
  const sentence = complete ? t(depositCount === 1 ? 'wp_done_one' : 'wp_done_other', { n: depositCount })
    : kind === 'ahead' ? t('wp_nothing', { date })
    : catchUp ? t('wp_catch_line', { amount, date })
    : t('wp_next', { amount, date })

  const dotsAria = `${t('week_of', { n: curWeek, total: totalWeeks })}, ${t(weeksDone === 1 ? 'wp_covered_one' : 'wp_covered_other', { n: weeksDone })}`

  return (
    <section className="card wp">
      <div className="sec-head"><h3>{t('wp_title')}</h3><span className="wp-week">{headRight}</span></div>

      {!complete && (
        <div className="wp-facts">
          {left != null && (
            <div className="wp-fact">
              <span className="wp-ic"><Icon name="calendar" size={16} stroke={2} /></span>
              <b>{t(left === 1 ? 'wp_weeks_one' : 'wp_weeks_other', { n: left })}</b>
              <span className="wp-cap">{t('wp_to_price')}</span>
            </div>
          )}
          <div className="wp-fact">
            <span className="wp-ic"><Icon name="coins" size={16} stroke={2} /></span>
            <b>{fmtNim(weekly, lang)}{NBSP}NIM</b>
            <span className="wp-cap">{t('wp_each')}</span>
            {fiatStr && <span className="wp-fiat">{`≈ ${fiatStr}`}</span>}
          </div>
          <div className="wp-fact">
            <span className={`wp-ic wp-tone-${tone}`}><Icon name="flag" size={16} stroke={2} /></span>
            <b className={`wp-flagval wp-tone-${tone}`}>{flagVal}</b>
            <span className="wp-cap">{flagCap}</span>
          </div>
        </div>
      )}

      {totalWeeks <= NUMBERED_MAX ? (
        <div className="wp-dots" role="img" aria-label={dotsAria}>
          {weekDots(p).map((d, i) => [
            <div key={`w${d.week}`} className="wp-week">
              <span className={`wp-dot ${d.state}`}>{d.state === 'covered' && <Icon name="check" size={11} stroke={2.6} />}</span>
              <span className={`wp-num${d.current ? ' now' : ''}`} aria-hidden="true">{d.week}</span>
            </div>,
            i < totalWeeks - 1 ? <i key={`c${d.week}`} className={`wp-conn${d.connectorAfter ? ' on' : ''}`} aria-hidden="true" /> : null,
          ])}
        </div>
      ) : (
        <WeekDots total={totalWeeks} done={complete ? totalWeeks : weeksDone} now={complete ? -1 : weekIdx} />
      )}

      <p className="wp-line"><i className={`wp-sdot ${complete ? 'mint' : tone}`} aria-hidden="true" />{sentence}</p>

      {kind === 'late' && canManage && (
        <div className="wp-acts">
          <button type="button" className="btn-sm" disabled={saved <= 0} onClick={onMove}>{t('late_move')}</button>
          {saved > 0
            ? <button type="button" className="btn-sm" onClick={onWithdraw}>{t('manage_back')}</button>
            : <button type="button" className="btn-sm" onClick={onDelete}>{t('manage_delete')}</button>}
        </div>
      )}

      {startUnlockBy && (
        <div className={`wp-start${startUnlockBy.state === 'passed' ? ' passed' : ''}`}>
          <span className="wp-start-ic"><Icon name="calendar" size={16} stroke={2} /></span>
          <div className="wp-start-text">
            <b className="wp-start-t">
              {startUnlockBy.state === 'by' ? t('sb_by', { date: fmtDate(startUnlockBy.date, lang) })
                : startUnlockBy.state === 'today' ? t('sb_today')
                : t('sb_passed')}
            </b>
            <span className="wp-start-l">
              {startUnlockBy.state === 'passed'
                ? t('sb_passed_line', { date: fmtDate(startUnlockBy.goalDate, lang) })
                : t('sb_line', { date: fmtDate(startUnlockBy.goalDate, lang) })}
            </span>
          </div>
        </div>
      )}

      {!complete && <p className="wp-note">{t('wp_note')}</p>}
    </section>
  )
}
