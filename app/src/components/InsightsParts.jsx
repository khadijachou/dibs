// "See your saving" (v1.3.0) building blocks: the weekly bars, the weeks ring and tiles, the goals bars, the day grid,
// the Savings entry row, the Home weekly recap and the goal's week-by-week card. All display only: every number comes
// from lib/insights.js (pure) over the goals already on this phone. Nothing is sent anywhere.
import { useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo, Icon, Ring } from './ui.jsx'
import { Medal } from './Badge.jsx'
import { getBadges } from '../lib/badges.js'
import { fmtEarned, fmtNim } from '../lib/format.js'
import { itemLabel } from '../lib/itemName.js'
import { progress } from '../lib/goals.js'
import { goalBrand } from '../screens/Home.jsx'
import { compactNim, goalWeekly, insights, longestRunWeeks, monthShareStats, recap, weekKey, weekStart, weeks8Progress } from '../lib/insights.js'
import { useEarnLog, weekGrowth } from '../lib/earnLog.js'
import { labSample } from '../lib/labSample.js'
import ShareMonth, { monthName } from './ShareMonth.jsx'
import { ChunkyCard, ChunkyButton } from './chunky.jsx'

// The weekday of a timestamp in the app's language ("Thursday", fr "jeudi", es "jueves"): the {day} of po_recap_since.
const weekdayName = (ms, lang) => new Intl.DateTimeFormat(lang, { weekday: 'long' }).format(new Date(ms)).replace(NNBSP, ' ')

// Short date for a bar label: day + short month in the user's language (Intl's narrow space swapped for a plain
// no-break space, as lib/format.js does, so Inter renders it).
const NNBSP = new RegExp(String.fromCharCode(0x202f), 'g')
const shortDate = (ms, lang) =>
  new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(new Date(ms)).replace(NNBSP, ' ')

// The 8 weekly bars. amounts: the compact figure above each bar and the week's Monday (or "Now") below.
// Current week in butter, the others coral, an empty week a thin grey bar.
function Bars({ weekly, weekStarts = null, amounts = false, ends = false }) {
  const { t, lang } = useApp()
  const max = Math.max(1, ...weekly)
  // .ins-ends sits after .ins-bars (a sibling), never inside it: a full-width child in the flex row would
  // squeeze the flex:1 bars down to zero width (v1.7.8 fix for the empty week-by-week chart).
  return (
    <>
      <div className={`ins-bars${amounts ? ' with-n' : ''}`}>
        {weekly.map((n, i) => {
          const now = i === weekly.length - 1
          const h = n > 0 ? Math.max(8, Math.round((n / max) * 100)) : 0
          const date = weekStarts ? shortDate(weekStarts[i], lang) : ''
          const label = weekStarts ? t('ins_bar_label', { date, n: fmtNim(n, lang) }) : undefined
          return (
            <div className="ins-bar" key={i} aria-label={label}>
              {amounts && <span className="ins-bar-n" aria-hidden="true">{n > 0 ? compactNim(n, lang) : ''}</span>}
              <span className="ins-bar-track" aria-hidden="true">
                <i className={`ins-bar-fill${now ? ' now' : ''}${n === 0 ? ' empty' : ''}`} style={n > 0 ? { height: `${h}%` } : undefined} />
              </span>
              {amounts && <span className="ins-bar-d" aria-hidden="true">{now ? t('ins_now') : date}</span>}
            </div>
          )
        })}
      </div>
      {ends && <div className="ins-ends" aria-hidden="true"><span>{t('gw_ago')}</span><span>{t('ins_now')}</span></div>}
    </>
  )
}

// Tiny bars for the Savings row: coral, empty weeks grey, no labels.
function MiniBars({ weekly }) {
  const max = Math.max(1, ...weekly)
  return (
    <span className="ins-mini" aria-hidden="true">
      {weekly.map((n, i) => (
        <i key={i} className={`ins-mini-bar${n === 0 ? ' empty' : ''}`} style={n > 0 ? { height: `${Math.max(22, Math.round((n / max) * 100))}%` } : undefined} />
      ))}
    </span>
  )
}

// The "NIM added per week" card (Insights page). Dibs 2.0 part 22: a chunky card with a coral chart tile beside the
// title and the 8-week total under it.
export function WeeklyCard({ data }) {
  const { t, lang } = useApp()
  return (
    <ChunkyCard className="card ins-card">
      <div className="ins-weekly-head">
        <span className="v2tile t36 coral" aria-hidden="true"><Icon name="chart" size={20} stroke={2.3} /></span>
        <div className="ins-weekly-htx">
          <h3>{t('ins_weekly')}</h3>
          <span className="small">{t('ins_total8', { n: fmtNim(data.total8, lang) })}</span>
        </div>
      </div>
      <Bars weekly={data.weekly} weekStarts={data.weekStarts} amounts />
    </ChunkyCard>
  )
}

// The weeks-saved ring and the three small stats (This month, Goals, Deposits). Dibs 2.0 part 22: the ring in a chunky
// card, each stat its own chunky card with a 30 px icon tile.
export function WeeksRow({ data }) {
  const { t, lang } = useApp()
  return (
    <div className="ins-row2">
      <ChunkyCard className="card ins-ring-card">
        <Ring value={data.weeksSaved / 8} size={78} stroke={8} track="var(--chunk-track)" color="#15896A" label={t('ins_ring_label', { n: data.weeksSaved })} />
        <div className="ins-ring-tx"><b>{t('ins_ring_n', { n: data.weeksSaved })}</b><span>{t('ins_ring')}</span></div>
      </ChunkyCard>
      <div className="ins-tiles">
        <ChunkyCard className="ins-tile">
          <span className="v2tile t30 mint" aria-hidden="true"><Icon name="coins" size={17} stroke={2.3} /></span>
          <span className="ins-tile-tx"><b>+{fmtNim(data.thisMonth, lang)}</b><span>{t('ins_tile_month')}</span></span>
        </ChunkyCard>
        <ChunkyCard className="ins-tile">
          <span className="v2tile t30 coral" aria-hidden="true"><Icon name="flag" size={17} stroke={2.3} /></span>
          <span className="ins-tile-tx"><b>{data.goalsCount}</b><span>{t('ins_tile_goals')}</span></span>
        </ChunkyCard>
        <ChunkyCard className="ins-tile">
          <span className="v2tile t30 butter" aria-hidden="true"><Icon name="check" size={17} stroke={2.6} /></span>
          <span className="ins-tile-tx"><b>{data.depositsThisMonth}</b><span>{t('ins_tile_deposits')}</span></span>
        </ChunkyCard>
      </div>
    </div>
  )
}

// Your goals side by side: one row per saving / unlocking / ready goal, with its progress.
export function GoalsSideBySide({ goals }) {
  const { t } = useApp()
  const list = goals.filter((g) => g.status === 'saving' || g.status === 'unlocking' || g.status === 'ready')
  if (!list.length) return null
  return (
    <ChunkyCard className="card ins-goals">
      <h3>{t('ins_goals')}</h3>
      {list.map((g) => {
        const pct = Math.round(progress(g) * 100)
        return (
          <div className="ins-goal" key={g.id}>
            <BrandLogo brand={goalBrand(g)} />
            <div className="ins-goal-main">
              <div className="ins-goal-top"><b>{itemLabel(t, g)}</b><span>{pct}%</span></div>
              <span className="ins-goal-bar" aria-hidden="true"><i className={pct >= 100 ? 'full' : undefined} style={{ width: `${Math.max(3, pct)}%` }} /></span>
            </div>
          </div>
        )
      })}
    </ChunkyCard>
  )
}

// Days you saved: 56 day squares (14 by 4), oldest top left, four mint shades by share of the best day.
export function DayGrid({ days }) {
  const { t } = useApp()
  const best = Math.max(0, ...days)
  const level = (n) => { if (n <= 0 || best <= 0) return 0; const s = n / best; return s <= 1 / 3 ? 1 : s <= 2 / 3 ? 2 : 3 }
  const total = days.filter((n) => n > 0).length
  return (
    <ChunkyCard className="card ins-days">
      <div className="sec-head"><h3>{t('ins_days')}</h3><span className="small">{t('ins_days_range')}</span></div>
      <div className="ins-grid" role="img" aria-label={t('ins_days_label', { d: total })}>
        {days.map((n, i) => <i key={i} className={`ins-cell l${level(n)}`} />)}
      </div>
      <div className="ins-legend" aria-hidden="true">
        <span>{t('ins_less')}</span>
        <i className="ins-cell l0" /><i className="ins-cell l1" /><i className="ins-cell l2" /><i className="ins-cell l3" />
        <span>{t('ins_more')}</span>
      </div>
    </ChunkyCard>
  )
}

// Savings entry: "Insights", the 8-week total, 8 mini bars and a chevron. Hidden with no counted deposit at all.
export function InsightsRow({ goals }) {
  const { t, lang, go } = useApp()
  const data = insights(goals, Date.now())
  if (!data.hasAny) return null
  return (
    <ChunkyCard as="button" type="button" className="sv-ins" onClick={() => go('insights')}>
      <span className="sv-ins-tile" aria-hidden="true"><Icon name="chart" size={20} /></span>
      <span className="sv-ins-tx">
        <b>{t('ins_title')}</b>
        <span>{t('ins_total8', { n: fmtNim(data.total8, lang) })}</span>
      </span>
      <MiniBars weekly={data.weekly} />
      <Icon name="chevron" size={18} />
    </ChunkyCard>
  )
}

// Weekly recap on Home: about the week before, shown once a week until the x closes it (dibs.recapSeen = that week's
// Monday). Only when last week had at least one counted deposit.
const SEEN = 'dibs.recapSeen'
const readSeen = () => { try { return localStorage.getItem(SEEN) } catch { return null } }
const writeSeen = (k) => { try { localStorage.setItem(SEEN, k) } catch { /* storage blocked */ } }

export function RecapCard({ goals }) {
  const { t, lang, go, address } = useApp()
  const [closed, setClosed] = useState(false)
  const now = Date.now()
  const data = recap(goals, now)
  const key = weekKey(now)
  // The pool line: the growth the log can vouch for across last week (lib/earnLog.js weekGrowth). The Lab sample's log
  // when a sample is open, else the stored log. Hidden (no line) when it cannot be measured.
  const stored = useEarnLog(address)
  const points = (labSample()?.log ?? stored)?.points || []
  // Last week is [data.start, this week's Monday): both are local-midnight Mondays, so the span is DST-safe.
  const pool = data ? weekGrowth(points, data.start, weekStart(now)) : null
  if (!data || closed || readSeen() === key) return null
  const close = () => { writeSeen(key); setClosed(true) }
  const letters = t('recap_letters').split(' ')
  return (
    <section className="recap">
      <div className="recap-head">
        <span className="recap-label">{t('recap_label')}</span>
        <button type="button" className="recap-x" aria-label={t('ob_close')} onClick={close}>×</button>
      </div>
      <div className="recap-amt">+{fmtNim(data.nim, lang)} NIM</div>
      <div className="recap-added">{t(data.daysWithDeposit === 1 ? 'recap_days_one' : 'recap_days_other', { d: data.daysWithDeposit })}</div>
      {pool && (
        <div className="recap-pool">
          <i className="recap-pool-dot" aria-hidden="true" />
          <span>{pool.sinceAt == null
            ? t('po_recap', { nim: fmtEarned(pool.nim, lang) })
            : t('po_recap_since', { nim: fmtEarned(pool.nim, lang), day: weekdayName(pool.sinceAt, lang) })}</span>
        </div>
      )}
      <div className="recap-strip" aria-hidden="true">
        {data.perDay.map((on, i) => <span key={i} className={`recap-day${on ? ' on' : ''}`}>{letters[i]}</span>)}
      </div>
      <div className="recap-div" />
      <div className="recap-foot">
        <span>{t('recap_weeks', { n: data.weeksSaved })}</span>
        <button type="button" className="recap-see" onClick={() => go('insights')}>{t('recap_link')}<i className="chev" aria-hidden="true">›</i></button>
      </div>
    </section>
  )
}

// Week by week on a goal (Goal details): the same 8 bars for this goal. Hidden with no counted deposit.
// Dibs 2.0 part 8b: the header sits outside a chunky card; the bars are restyled through the .gw2 class (CSS only).
export function GoalWeekCard({ goal }) {
  const { t, lang } = useApp()
  const { weekly, total8 } = goalWeekly(goal, Date.now())
  if (!(total8 > 0)) return null
  return (
    <div className="gd-plan">
      <div className="gd-sec"><h3>{t('gw_title')}</h3><span className="gd-sec-r">{t('ins_total8', { n: fmtNim(total8, lang) })}</span></div>
      <ChunkyCard className="gw2">
        <Bars weekly={weekly} ends />
      </ChunkyCard>
    </div>
  )
}

// Personal bests (Insights): the best week and the longest run, then the two new badges with their state.
function BestBadgeRow({ id, earned, progressText }) {
  const { t } = useApp()
  return (
    <div className="bests-badge">
      <Medal id={id} earned={earned} size={34} />
      <div className="bests-badge-tx"><b>{t(`badge_${id}`)}</b><small>{earned ? t(`badge_${id}_done`) : t(`badge_${id}_how`)}</small></div>
      {earned
        ? <span className="bests-state earned">{t('ins_earned')}</span>
        : progressText && <span className="bests-state prog">{progressText}</span>}
    </div>
  )
}

export function PersonalBests({ goals }) {
  const { t, lang } = useApp()
  const now = Date.now()
  const data = insights(goals, now)
  const badges = getBadges()
  const bw = data.bestWeek
  const run = longestRunWeeks(goals, now)
  return (
    <ChunkyCard className="card ins-bests">
      <h3>{t('ins_bests')}</h3>
      <div className="bests-tiles">
        <div className="best-tile star">
          <span className="best-ic" aria-hidden="true">★</span>
          <b>{fmtNim(bw ? bw.nim : 0, lang)} NIM</b>
          <span>{bw ? t('ins_best_week', { date: shortDate(bw.start, lang) }) : t('ins_run')}</span>
        </div>
        <div className="best-tile run">
          <span className="best-ic" aria-hidden="true">↗</span>
          {/* Dibs 2.0 part 22: plural so a single week reads "1 week", not "1 weeks". */}
          <b>{t(run === 1 ? 'ins_run_n_one' : 'ins_run_n_other', { n: run })}</b>
          <span>{t('ins_run')}</span>
        </div>
      </div>
      {/* Part 2: the two Insights badges with their state. */}
      <BestBadgeRow id="best_week" earned={Boolean(badges.best_week)} />
      <BestBadgeRow id="weeks8" earned={Boolean(badges.weeks8)} progressText={`${Math.min(8, weeks8Progress(goals, now))} / 8`} />
    </ChunkyCard>
  )
}

// Share my {month}: hidden in a month with no counted deposit. Opens the Share your month sheet.
export function ShareMonthButton({ goals }) {
  const { t, lang } = useApp()
  const [open, setOpen] = useState(false)
  const stats = monthShareStats(goals, Date.now())
  if (!(stats.nim > 0)) return null
  return (
    <>
      <ChunkyButton variant="secondary" size={52} className="sm-btn" onClick={() => setOpen(true)}>
        <span className="sm-btn-ic" aria-hidden="true"><Icon name="share" size={18} /></span>
        {t('share_month_btn', { month: monthName(Date.now(), lang) })}
      </ChunkyButton>
      {open && <ShareMonth onClose={() => setOpen(false)} />}
    </>
  )
}
