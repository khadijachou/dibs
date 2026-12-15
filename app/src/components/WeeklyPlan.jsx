import { useApp } from '../App.jsx'
import { Icon, WeekDots, useFiat } from './ui.jsx'
import { ChunkyCard, ChunkyButton } from './chunky.jsx'
import { fmtNim, fmtDate } from '../lib/format.js'
import { fmtFiatValue } from '../lib/fiatValue.js'
import { planOf } from '../lib/pace.js'
import { weekDots, weeksLeftFact, paceTone, isComplete, isCatchUp } from '../lib/weeklyPlan.js'

// Dibs 2.0 part 8a Weekly plan, right after Dib's line on Goal details. Display only: planOf(goal) gives every number,
// no SDK, no storage. The Goal screen renders this only for a saving goal (hidden for unlocking, ready, bought,
// withdrawn). At 100 % the facts and the note are hidden and the dots are all covered; the "Plan complete" sentence
// now lives in Dib's bubble (components/GoalDib.jsx), so it is not repeated here.
//   The section header (title + "Week n of m") sits OUTSIDE the chunky card. The green-dot status line was removed.
//   canManage + onMove/onWithdraw/onDelete: the two late buttons, shown only at two or more weeks to catch up.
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

  const dotsAria = `${t('week_of', { n: curWeek, total: totalWeeks })}, ${t(weeksDone === 1 ? 'wp_covered_one' : 'wp_covered_other', { n: weeksDone })}`

  return (
    <div className="gd-plan">
      <div className="gd-sec"><h3>{t('wp_title')}</h3><span className="gd-sec-r">{headRight}</span></div>
      <ChunkyCard as="section" className="wp2">

        {!complete && (
          <div className="wp2-stats">
            {left != null && (
              <div className="wp2-stat">
                <span className="wp2-tile tile-cal"><Icon name="calendar" size={17} stroke={2.2} /></span>
                <b>{t(left === 1 ? 'wp_weeks_one' : 'wp_weeks_other', { n: left })}</b>
                <span className="wp2-cap">{t('wp_to_price')}</span>
              </div>
            )}
            <div className="wp2-stat">
              <span className="wp2-tile tile-coin"><Icon name="coins" size={17} stroke={2.2} /></span>
              <b>{fmtNim(weekly, lang)}{NBSP}NIM</b>
              <span className="wp2-cap">{t('wp_each')}{fiatStr && <em className="wp2-fiat">{`≈ ${fiatStr}`}</em>}</span>
            </div>
            <div className="wp2-stat">
              <span className="wp2-tile tile-flag"><Icon name="flag" size={17} stroke={2.2} /></span>
              <b className={`wp2-tone-${tone}`}>{flagVal}</b>
              <span className="wp2-cap">{flagCap}</span>
            </div>
          </div>
        )}

        {totalWeeks <= NUMBERED_MAX ? (
          <div className="wp2-weeks" role="img" aria-label={dotsAria}>
            {weekDots(p).map((d) => (
              <div key={d.week} className="wp2-week">
                <span className={`wp2-dot ${d.state}`}>
                  {d.state === 'covered' ? <Icon name="check" size={13} stroke={2.8} />
                    : d.state === 'last' ? <Icon name="gift" size={14} stroke={2.2} /> : null}
                </span>
                <span className={`wp2-num${d.current ? ' now' : ''}`} aria-hidden="true">{d.week}</span>
              </div>
            ))}
          </div>
        ) : (
          <WeekDots total={totalWeeks} done={complete ? totalWeeks : weeksDone} now={complete ? -1 : weekIdx} />
        )}

        {kind === 'late' && canManage && (
          <div className="wp2-acts">
            <ChunkyButton variant="secondary" disabled={saved <= 0} onClick={onMove}>{t('late_move')}</ChunkyButton>
            {saved > 0
              ? <ChunkyButton variant="secondary" onClick={onWithdraw}>{t('manage_back')}</ChunkyButton>
              : <ChunkyButton variant="secondary" onClick={onDelete}>{t('manage_delete')}</ChunkyButton>}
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

        {!complete && <p className="wp2-note">{t('wp_note')}</p>}
      </ChunkyCard>
    </div>
  )
}
