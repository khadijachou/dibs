import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { listGoals, savedNim } from '../lib/goals.js'
import { notStarted } from '../lib/firstStart.js'
import { currentDaily, dailyState, markDailyShown } from '../lib/quests.js'
import { XP_EVENT } from '../lib/xp.js'
import { playMilestone, playTing, playTick } from '../lib/sound.js'
import { enqueueMoment } from '../lib/dibMoments.js'
import { goalBrand } from '../screens/Home.jsx'
import { Icon } from './ui.jsx'
import { ChunkyCard, ProgressTrack, DibSays } from './chunky.jsx'
import { Dib } from './Dib.jsx'

// Profile > Quests > Daily quests (v1.2.0, restyled Dibs 2.0 part 7b): three daily quests, the same three all day, each
// its own chunky card. Slot 1 is the check-in (the daily-visit 5 XP, shown already done, no new XP). A card is a button
// that opens the place where the quest completes; the screen's own hook records it. Everything is on the phone
// (lib/quests.js). Display only: the logic (what counts, the XP, the completion moment, every tap target) is unchanged;
// only the look changed.
const DQ_XP = (id) => (id === 'add' ? 15 : 5)
const reducedMotion = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }
// The "category" quest tile carries the chip's own icon; every other quest has a fixed glyph. A kind not in the table
// falls back to a sparkle. Tones: coral (do something now), butter (look at the app), mint (your numbers).
const CHIP_ICON = { electronics: 'phone', tools: 'bulb', games: 'game', travel: 'travel', shopping: 'bag', streaming: 'play', food: 'food' }
const dqTone = (id) => ({ open: 'coral', add: 'coral', goal: 'coral', catalog: 'coral', savings: 'butter', badges: 'butter', category: 'butter', insights: 'mint', history: 'mint' }[id] || 'butter')
const dqIcon = (s) => (s.id === 'category' ? (CHIP_ICON[s.chip] || 'bag')
  : ({ open: 'calendar', add: 'coins', goal: 'flag', catalog: 'bag', savings: 'coins', badges: 'sparkle', insights: 'chart', history: 'tabHistory' }[s.id] || 'sparkle'))

// Done real quests (not the check-in) whose completion moment has not been shown yet.
const unshownKeys = ({ set, st }) => st.slots.filter((s) => s.done && s.id !== 'open' && !(set.shown || []).includes(s.key)).map((s) => s.key)

export default function DailyQuests() {
  const { t, address, go } = useApp()
  const read = () => { const goals = listGoals(address); const set = currentDaily(goals); return { set, st: dailyState(set, goals) } }
  const [data, setData] = useState(read)
  const { set, st } = data
  useEffect(() => {
    const on = () => setData(read())
    const events = ['dibs:goals', XP_EVENT]
    events.forEach((e) => window.addEventListener(e, on))
    return () => events.forEach((e) => window.removeEventListener(e, on))
  }, [address]) // eslint-disable-line react-hooks/exhaustive-deps

  // The completion moment plays once per done quest, the first time the card shows it done (on this screen, or on return
  // from another screen). It is recorded in dibs.daily.shown (lib/quests.js), so it never replays, even after a reload.
  const pillRefs = useRef({})
  const started = useRef(new Set())
  const [just, setJust] = useState(() => new Set())
  useEffect(() => {
    const fresh = unshownKeys(data).filter((k) => !started.current.has(k))
    if (!fresh.length) return
    fresh.forEach((k) => started.current.add(k))
    markDailyShown(fresh, listGoals(address)) // record now: shown once ever, even if a reload interrupts the animation
    playTick() // tap feel (4c): a quest ticked done; silent when Sound is off
    if (st.full) enqueueMoment('quests_done') // Dib cheers all three done on the next Home show (4c)
    if (reducedMotion()) return
    if (st.full) playMilestone(); else playTing() // one sound per moment
    setJust((s) => new Set([...s, ...fresh]))
    fresh.forEach((k) => setTimeout(() => flyPill(pillRefs.current[k]), 320))
    setTimeout(() => setJust(new Set()), st.full ? 1200 : 1100)
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  const brandName = (goalId) => { const g = listGoals(address).find((x) => x.id === goalId); return g ? goalBrand(g).name : '' }
  const nameOf = (s) => s.id === 'open' ? t('dq_checkin')
    : s.id === 'savings' ? t('dq_savings')
    : s.id === 'catalog' ? t('dq_catalog')
    : s.id === 'category' ? t('dq_category', { category: t(`chip_${s.chip}`) })
    : s.id === 'goal' ? t('dq_goal', { brand: brandName(s.goalId) })
    : s.id === 'history' ? t('dq_history')
    : s.id === 'badges' ? t('dq_badges')
    : s.id === 'insights' ? t('dq_insights')
    : (() => { const g = listGoals(address).find((x) => x.id === s.goalId); return g && notStarted(g, savedNim(g)) ? t('fd_dq_first', { brand: brandName(s.goalId) }) : t('dq_add', { brand: brandName(s.goalId) }) })()
  const openSlot = (s) => {
    if (s.id === 'savings') go('stake')
    else if (s.id === 'catalog') go('catalog')
    else if (s.id === 'category') go('catalog', { chip: s.chip })
    else if (s.id === 'goal') go('goal', { goalId: s.goalId, mode: 'details' })
    else if (s.id === 'history') go('history')
    else if (s.id === 'badges') go('profile', { section: 'badges', sectionAt: Date.now() })
    else if (s.id === 'insights') go('insights')
    else if (s.id === 'add') go('goal', { goalId: s.goalId, mode: 'add' })
  }

  // The bottom line: Dib cheers; "Finish all three for +5 XP" (value bold) until the day is full, then the quests-done line.
  const foot = st.full ? t('dib_m_quests_done') : t('footer')
  const footNode = foot.split(/(\+\d+)/).map((part, i) => (/^\+\d+$/.test(part) ? <b key={i}>{part}</b> : part))

  return (
    <>
      <div className="sec-head">
        <h3>{t('prof_quests_daily')}</h3>
        <span className="small">{t('count', { n: st.doneCount, total: st.total })}</span>
      </div>
      <div className="q3-list">
        {st.slots.map((s) => {
          const inner = (
            <>
              <span className={`q3-tile q3-56 t-${dqTone(s.id)}`} aria-hidden="true"><Icon name={dqIcon(s)} size={28} stroke={2.3} /></span>
              <span className="q3-mid">
                <span className={`q3-name${s.done ? ' done' : ''}`}>{nameOf(s)}</span>
                <ProgressTrack className={`q3-track butter${s.done ? ' on' : ''}`} percent={s.done ? 100 : 0} color="#FFC94D" label={`${s.done ? 1 : 0} / 1`} />
              </span>
              <span className="q3-rew">
                <span ref={(el) => { pillRefs.current[s.key] = el }} className={`q3-gift${s.done ? ' done' : ''}${just.has(s.key) ? ' draw' : ''}`} aria-hidden="true">
                  {s.done ? <Icon name="check" size={22} stroke={3} /> : <Icon name="gift" size={22} stroke={2.3} />}
                </span>
                <em className={`q3-xp${s.done ? ' done' : ''}`}>{t('xp_plus', { n: DQ_XP(s.id) })}</em>
              </span>
            </>
          )
          if (s.done || s.id === 'open') return <ChunkyCard key={s.key} className="q3">{inner}</ChunkyCard>
          return <ChunkyCard key={s.key} as="button" type="button" className="q3 q3-tap" onClick={() => openSlot(s)}>{inner}</ChunkyCard>
        })}
      </div>
      <DibSays className="q3-says" layout="side" size={56} art={<Dib pose="cheer" size={56} />} text={footNode} />
    </>
  )
}

// Sends a pill from a row up to the level bar, then flashes the bar. Transform and opacity only; best effort (on the
// Profile 2.0 identity card there is no .lvl-bar, so this quietly does nothing).
function flyPill(el) {
  try {
    const bar = document.querySelector('.lvl-bar')
    if (!el || !bar) return
    const a = el.getBoundingClientRect()
    const b = bar.getBoundingClientRect()
    if (!a.width || !b.width) return
    const fly = document.createElement('span')
    fly.className = 'dq-fly'
    fly.textContent = el.textContent
    fly.style.left = `${a.left}px`
    fly.style.top = `${a.top}px`
    fly.style.width = `${a.width}px`
    fly.style.height = `${a.height}px`
    document.body.appendChild(fly)
    const dx = (b.left + b.width / 2) - (a.left + a.width / 2)
    const dy = (b.top + b.height / 2) - (a.top + a.height / 2)
    const anim = fly.animate(
      [{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.7)`, opacity: 0 }],
      { duration: 600, easing: 'cubic-bezier(.2,.7,.2,1)' },
    )
    anim.onfinish = () => {
      fly.remove()
      bar.classList.add('xp-flash')
      setTimeout(() => bar.classList.remove('xp-flash'), 500)
    }
  } catch { /* animation is display only */ }
}
