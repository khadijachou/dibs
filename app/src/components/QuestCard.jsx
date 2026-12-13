import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { listGoals } from '../lib/goals.js'
import { checkQuest, currentDaily, dailyState, weeklyXp } from '../lib/quests.js'
import { XP_EVENT, dayKey, getDailyDays, getQuestsDone } from '../lib/xp.js'
import { MONTHLY_TARGET, MONTHLY_XP, getMonthly, lastOfMonth, longMonth, monthState, subMonth, upperMonth } from '../lib/monthly.js'
import { detailText } from '../lib/itemName.js'
import { fmtNim, fmtDate } from '../lib/format.js'
import { goalBrand } from '../screens/Home.jsx'
import { Icon } from './ui.jsx'
import { ProgressTrack } from './chunky.jsx'
import { MonthBadge } from './MonthBadge.jsx'
import DailyQuests from './DailyQuests.jsx'

// Profile, Quests section (v1.2.0, restyled Dibs 2.0 part 6b): the daily quests card (its own "Daily quests" header
// lives in DailyQuests), then the Quest of the week card. The weekly card is optional (hidden when no quest applies or
// its goal is gone); the daily card is always there. id: lets Home's strip scroll to the section.
const short = (t, g) => `${goalBrand(g).name} ${detailText(t, g, { short: true })}` // same name as WeekCard

export default function QuestCard({ id = undefined }) {
  return (
    <section className="quest" id={id}>
      <ChallengeCard />
      <DailyQuests />
      <WeekCard />
    </section>
  )
}

// This month's challenge (Dibs 2.0 part 7a): finish 20 quests for +50 XP and the month badge. Display only, read from the
// records the app already keeps (lib/monthly.js). No pressure: nothing counts down and a missed month simply starts over.
// view is a Lab-only override of the month state; without it the card reads and watches storage.
export function ChallengeCard({ view = null }) {
  const { t, lang } = useApp()
  const read = () => monthState({ days: getDailyDays(), weeklyDone: getQuestsDone(), monthly: getMonthly() })
  const [st, setSt] = useState(view || read)
  useEffect(() => {
    if (view) { setSt(view); return undefined }
    const on = () => setSt(read())
    const events = ['dibs:goals', XP_EVENT, 'dibs:badges']
    events.forEach((e) => window.addEventListener(e, on))
    return () => events.forEach((e) => window.removeEventListener(e, on))
  }, [view]) // eslint-disable-line react-hooks/exhaustive-deps

  const { key, count, done } = st
  const pct = Math.min(100, Math.round((count / MONTHLY_TARGET) * 100))
  const sub = t('month_sub', { date: fmtDate(lastOfMonth(key), lang), month: subMonth(key, lang), xp: MONTHLY_XP })
  return (
    <div className={`chunk-card month-card${done ? ' done' : ''}`}>
      <div className="month-top">
        <MonthBadge monthKey={key} size={76} earned={done} className="month-art" />
        <div className="month-tx">
          <span className="month-tag">{t('month_tag', { MONTH: upperMonth(key, lang) })}{done ? ` ${t('month_done')}` : ''}</span>
          <b className="month-title">{t('month_title', { n: MONTHLY_TARGET })}</b>
          <p className="month-sub">{sub}</p>
        </div>
      </div>
      <div className="month-bar">
        <ProgressTrack className="month-track" percent={pct} color="#E8482A" label={`${count} / ${MONTHLY_TARGET}`} />
        <span className={`month-gift${done ? ' on' : ''}`} aria-hidden="true"><Icon name={done ? 'check' : 'gift'} size={22} stroke={done ? 3 : 2.3} /></span>
      </div>
    </div>
  )
}

// Quest of the week card (round, week, new, two, days5). Optional; hidden when none applies or its goal is gone.
function WeekCard() {
  const { t, lang, address, go } = useApp()
  const read = () => checkQuest(listGoals(address))
  const [q, setQ] = useState(read)
  useEffect(() => {
    const on = () => setQ(read())
    const events = ['dibs:goals', XP_EVENT]
    events.forEach((e) => window.addEventListener(e, on))
    return () => events.forEach((e) => window.removeEventListener(e, on))
  }, [address]) // eslint-disable-line react-hooks/exhaustive-deps

  const { quest, state } = q
  if (!quest || !state || state.hidden) return null
  const goal = quest.goalId ? listGoals(address).find((g) => g.id === quest.goalId) : null
  const item = goal ? short(t, goal) : ''
  const amount = fmtNim(quest.amount || 0, lang)
  const category = quest.chip ? t(`chip_${quest.chip}`) : ''
  const name = t(`quest_${quest.id}`)
  const xp = weeklyXp(quest.id)
  const n = state.count ?? 0
  const text = state.done ? t('quest_next')
    : quest.id === 'round' ? t('quest_round_text', { item, from: quest.from, to: quest.to, amount })
    : quest.id === 'week' ? t('quest_week_text', { amount, item })
    : quest.id === 'two' ? t('quest_two_text', { n })
    : quest.id === 'days5' ? t('quest_days5_text', { n })
    : t('quest_new_text', { category })
  const action = state.done ? null
    : quest.id === 'new' ? <button type="button" className="btn quest-btn" onClick={() => go('catalog', { chip: quest.chip })}>{t('quest_browse', { category })}</button>
    : quest.id === 'days5' ? null
    : quest.id === 'two' ? <button type="button" className="btn quest-btn" onClick={() => go('stake')}>{t('quest_two_btn')}</button>
    : <button type="button" className="btn quest-btn" onClick={() => go('goal', { goalId: quest.goalId, mode: 'add', amount: quest.amount })}>{t('quest_add', { amount })}</button>

  // Dibs 2.0 part 6b: a chunky card with a light mint tint, a small-caps teal tag (done / in progress), the title,
  // a mint progress track carrying the XP, then the existing sub line and action. Logic above is unchanged.
  return (
    <div className={`chunk-card week-card${state.done ? ' done' : ''}`}>
      <span className="week-tag">{t(state.done ? 'quest_week_tag_done' : 'quest_week_tag_live')}</span>
      <b className="week-name">{name}</b>
      <ProgressTrack className="week-track" percent={Math.round(state.progress * 100)} color="#15896A" label={`${t('xp_plus', { n: xp })} XP`} />
      <p className="week-text">{text}</p>
      {action}
    </div>
  )
}

// Home's Quests strip: today's daily set (read only; nothing is picked or recorded here). null only before onboarding,
// when there is no set at all.
export function dailyStrip(goals, now = Date.now()) {
  let set = null
  try { set = JSON.parse(localStorage.getItem('dibs.daily')) } catch { set = null }
  if (!set || set.day !== dayKey(now)) return null
  const st = dailyState(set, goals, now)
  if (!st.total) return null
  return { doneCount: st.doneCount, total: st.total, full: st.full }
}

// Home's second quest line (Dibs 2.0 part 7a): this month's challenge progress, muted, under the butter bar. view is a
// Lab-only override; without it the line reads and watches storage like the card.
export function MonthHomeLine({ view = null }) {
  const { t, lang } = useApp()
  const read = () => monthState({ days: getDailyDays(), weeklyDone: getQuestsDone(), monthly: getMonthly() })
  const [m, setM] = useState(view || read)
  useEffect(() => {
    if (view) { setM(view); return undefined }
    const on = () => setM(read())
    const events = ['dibs:goals', XP_EVENT, 'dibs:badges']
    events.forEach((e) => window.addEventListener(e, on))
    return () => events.forEach((e) => window.removeEventListener(e, on))
  }, [view]) // eslint-disable-line react-hooks/exhaustive-deps
  return <small className="month-home">{t('month_home', { month: longMonth(m.key, lang), done: m.count, n: MONTHLY_TARGET })}</small>
}

export function QuestStrip({ onOpen }) {
  const { t, address } = useApp()
  const [, redraw] = useState(0)
  useEffect(() => {
    const on = () => redraw((n) => n + 1)
    const id = setTimeout(on, 0)
    const events = ['dibs:goals', XP_EVENT]
    events.forEach((e) => window.addEventListener(e, on))
    return () => { clearTimeout(id); events.forEach((e) => window.removeEventListener(e, on)) }
  }, [address])
  const d = dailyStrip(listGoals(address))
  if (!d) return null
  // Dibs 2.0 part 4b: a butter flag tile, "Today's quests", and a butter progress track with "{done} / 3" on it.
  return (
    <button type="button" className="quest-strip2" onClick={onOpen}>
      <span className="qs2-tile" aria-hidden="true"><Icon name="flag" size={22} stroke={2.4} /></span>
      <span className="qs2-tx">
        <b>{t('home_quests_title')}</b>
        <ProgressTrack className="qs2-track" percent={(d.doneCount / d.total) * 100} color="#FFC94D" label={`${d.doneCount} / ${d.total}`} />
        <MonthHomeLine />
      </span>
      <span className="chev" aria-hidden="true">›</span>
    </button>
  )
}
