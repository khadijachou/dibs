import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { listGoals } from '../lib/goals.js'
import { checkQuest, dailyState, weeklyXp } from '../lib/quests.js'
import { XP_EVENT, dayKey, getDailyDays, getQuestsDone } from '../lib/xp.js'
import { MONTHLY_TARGET, MONTHLY_XP, getMonthly, lastOfMonth, longMonth, monthState, subMonth, upperMonth } from '../lib/monthly.js'
import { fmtDate } from '../lib/format.js'
import { Icon } from './ui.jsx'
import { ChunkyCard, ProgressTrack } from './chunky.jsx'
import { MonthBadge } from './MonthBadge.jsx'
import DailyQuests from './DailyQuests.jsx'

// Profile, Quests section (v1.2.0, restyled Dibs 2.0 part 7b): the daily quests (their own "Daily quests" header lives in
// DailyQuests), then the Quest of the week, each row its own chunky card. The weekly card always shows now: with the
// week's quest when there is one, else an empty line. id: lets Home's strip scroll to the section.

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

// Icon per weekly kind for the 60 px mint tile.
const WEEK_ICON = { round: 'chart', week: 'calendar', new: 'gift', two: 'flag', days5: 'calendar' }
// The track label is the quest's own progress: a count for two/days5, else the percent it has reached.
const weekLabel = (t, quest, state) => (quest.id === 'two' ? `${state.count ?? (state.done ? 2 : 0)} / 2`
  : quest.id === 'days5' ? t('quest_prog_days', { n: state.count ?? (state.done ? 5 : 0) })
  : `${Math.round((state.done ? 1 : (state.progress || 0)) * 100)}%`)

// Quest of the week (round, week, new, two, days5): its own header row, then one chunky card. Same shape as the daily
// cards, with a 60 px mint tile, the quest's own progress on a mint track, and the reward column. No quest this week (or
// its goal is gone): the header still shows, and the card carries the "a new quest on Monday" line. Tap targets are
// unchanged: tapping the card goes where the old action button went (new to the category, two to Savings, round/week to
// the goal's Add), and days5 and done cards are not tappable.
function WeekCard() {
  const { t, address, go } = useApp()
  const read = () => checkQuest(listGoals(address))
  const [q, setQ] = useState(read)
  useEffect(() => {
    const on = () => setQ(read())
    const events = ['dibs:goals', XP_EVENT]
    events.forEach((e) => window.addEventListener(e, on))
    return () => events.forEach((e) => window.removeEventListener(e, on))
  }, [address]) // eslint-disable-line react-hooks/exhaustive-deps

  const { quest, state } = q
  const header = (
    <div className="sec-head">
      <h3>{t('prof_quests_week')}</h3>
      <span className="small">{t('quest_next')}</span>
    </div>
  )
  if (!quest || !state || state.hidden) {
    return <>{header}<ChunkyCard className="q3 w3 w3-empty"><p className="w3-emptytx">{t('quest_next')}</p></ChunkyCard></>
  }
  const name = t(`quest_${quest.id}`)
  const xp = weeklyXp(quest.id)
  const onTap = state.done ? null
    : quest.id === 'new' ? () => go('catalog', { chip: quest.chip })
    : quest.id === 'days5' ? null
    : quest.id === 'two' ? () => go('stake')
    : () => go('goal', { goalId: quest.goalId, mode: 'add', amount: quest.amount })
  const inner = (
    <>
      <span className="q3-tile q3-60 t-mint" aria-hidden="true"><Icon name={WEEK_ICON[quest.id] || 'gift'} size={30} stroke={2.3} /></span>
      <span className="q3-mid">
        <span className={`q3-name${state.done ? ' done' : ''}`}>{name}</span>
        <ProgressTrack className="q3-track mint" percent={Math.round((state.done ? 1 : (state.progress || 0)) * 100)} color="#15896A" label={weekLabel(t, quest, state)} />
      </span>
      <span className="q3-rew">
        <span className={`q3-gift${state.done ? ' done' : ''}`} aria-hidden="true">{state.done ? <Icon name="check" size={22} stroke={3} /> : <Icon name="gift" size={22} stroke={2.3} />}</span>
        <em className={`q3-xp${state.done ? ' done' : ''}`}>{t('xp_plus', { n: xp })}</em>
      </span>
    </>
  )
  return (
    <>
      {header}
      {onTap
        ? <ChunkyCard as="button" type="button" className="q3 w3 q3-tap" onClick={onTap}>{inner}</ChunkyCard>
        : <ChunkyCard className="q3 w3">{inner}</ChunkyCard>}
    </>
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
