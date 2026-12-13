import { useApp } from '../App.jsx'
import { ChunkyCard } from './chunky.jsx'
import { Icon } from './ui.jsx'
import { insights, lastWeek } from '../lib/insights.js'
import { fmtNim } from '../lib/format.js'

// Dibs 2.0 part 4b: the Home weekly card (replaces the "LAST WEEK" recap card). A mint calendar tile with the weeks-
// saved title and last week's figure, a Monday-to-Sunday day row (a deposit day is a mint circle with a tick), and
// "See insights" bottom right. Display only: every number comes from lib/insights.js (pure) over the goals on this
// phone. Shown once there is any counted deposit, so the day row and the figure have something to say; the × is gone.
export default function HomeWeek({ goals }) {
  const { t, lang, go } = useApp()
  const now = Date.now()
  const data = insights(goals, now)
  if (!data.hasAny) return null
  const lw = lastWeek(goals, now)
  const letters = t('recap_letters').split(' ')
  const n = data.weeksSaved
  const title = n === 0 ? t('home_week_title_zero') : n === 1 ? t('home_week_title_one') : t('home_week_title_other', { n })
  const sub = lw.nim > 0 ? t('home_week_sub', { nim: fmtNim(lw.nim, lang) }) : t('home_week_sub_short')
  return (
    <ChunkyCard className="hw">
      <div className="hw-head">
        <span className="hw-tile" aria-hidden="true"><Icon name="calendar" size={24} stroke={2.4} /></span>
        <div className="hw-tx"><b>{title}</b><span>{sub}</span></div>
      </div>
      <div className="hw-days" role="img" aria-label={t('recap_weeks', { n })}>
        {lw.perDay.map((on, i) => (
          <span key={i} className={`hw-day${on ? ' on' : ''}`}>
            <i className="hw-dot" aria-hidden="true">{on && <Icon name="check" size={16} stroke={3} />}</i>
            <em>{letters[i]}</em>
          </span>
        ))}
      </div>
      <button type="button" className="hw-see" onClick={() => go('insights')}>{t('recap_link')}<i className="chev" aria-hidden="true">›</i></button>
    </ChunkyCard>
  )
}
