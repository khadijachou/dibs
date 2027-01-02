// Dib reacts to moments on Home (Dibs 2.0 part 4c). A moment is a happy beat the app already knows about (a deposit
// landed, a goal crossed a mark, a card is ready, the day's quests are done, the reward popup fired). This module is
// the pure core (which moment, which pose, who wins when several are due) plus a small localStorage-backed queue and
// a tiny voice player. Display only: nothing here is a money call, reads the chain or the server, or leaves the phone.
//
// How it flows: the event screens (Goal, Plan, Redeem, the daily quests, the reward popup) call enqueueMoment() the
// moment the thing happens. The moments wait in a queue on the phone. The next time Home shows, DibLine takes the queue,
// plays the highest-priority one (Dib strikes a pose and the bubble switches for 2.5 s), and clears the rest, so a
// reload never replays one. A handful are "once per goal" (milestones, 100 %, the first deposit, the card ready): once
// shown for a goal, they are remembered and never queue again.
import { soundOff } from './sound.js'

// Each moment: the pose Dib strikes, whether the line carries the deposit amount, and whether it fires at most once per
// goal. Poses live in public/dib/{pose}-{light|dark}.svg. The pose set's sixth art is "oops", not a cheer, so every
// cheer moment uses the cheer pose (squirrel-2-cheer), the one onboarding uses. No sad or guilt pose, ever.
export const MOMENTS = {
  deposit_done: { pose: 'stash', amount: true },
  first_deposit: { pose: 'stash', once: true },
  new_week: { pose: 'cheer' },
  milestone_25: { pose: 'cheer', once: true },
  milestone_50: { pose: 'cheer', once: true },
  milestone_75: { pose: 'cheer', once: true },
  goal_reached: { pose: 'cheer', once: true },
  card_ready: { pose: 'wave', once: true },
  card_redeemed: { pose: 'cheer' },
  new_goal: { pose: 'plan' },
  quests_done: { pose: 'cheer' },
  cp_moment: { pose: 'cheer', amount: true }, // v2.2: a friend chipped in to one of your goals
  tg_moment: { pose: 'cheer' }, // v2.2.2: a friend you chipped in to said thanks
  rewards_in: { pose: 'stash', amount: true },
}

// Highest first. goal_reached > card_ready > milestone (75 > 50 > 25) > first_deposit > new_week > deposit_done, then
// the rest in table order (card_redeemed, new_goal, quests_done, rewards_in rank below deposit_done).
export const PRIORITY = [
  'goal_reached', 'card_ready', 'milestone_75', 'milestone_50', 'milestone_25',
  'first_deposit', 'new_week', 'deposit_done', 'card_redeemed', 'new_goal', 'quests_done', 'cp_moment', 'tg_moment', 'rewards_in',
]
export const rankOf = (m) => { const i = PRIORITY.indexOf(m); return i < 0 ? PRIORITY.length : i }
export const poseOf = (m) => MOMENTS[m]?.pose || 'cheer'
export const isOnce = (m) => Boolean(MOMENTS[m]?.once)
export const hasAmount = (m) => Boolean(MOMENTS[m]?.amount)

// The highest-priority moment of a list, or null. Items may be plain keys or { m, ... } records; the record is kept.
export function pickHighest(items = []) {
  let best = null
  const key = (it) => (typeof it === 'string' ? it : it?.m)
  for (const it of items) {
    const m = key(it)
    if (!m || !MOMENTS[m]) continue
    if (!best || rankOf(m) < rankOf(key(best))) best = it
  }
  return best || null
}

// The moments a deposit raises, from the goal progress before and after it (0..1) and two facts the caller reads:
// whether it is the goal's first real deposit and the first real deposit of the local week. deposit_done always;
// first_deposit and new_week when they apply; each 25/50/75 mark just crossed, and goal_reached at 100 %. A jump past
// several marks lists them all; once-per-goal plus the queue's "highest only" mean the user sees the top one.
export function depositMoments({ before = 0, after = 0, firstDeposit = false, newWeek = false } = {}) {
  const out = ['deposit_done']
  if (firstDeposit) out.push('first_deposit')
  if (newWeek) out.push('new_week')
  for (const m of [25, 50, 75]) if (before < m / 100 && after >= m / 100) out.push(`milestone_${m}`)
  if (before < 1 && after >= 1) out.push('goal_reached')
  return out
}

// ---- The queue, the once-per-goal flags and the "percent last shown on Home" (all display only, this device only) ----
export const QUEUE_KEY = 'dibs.dibm.queue' // [ { m, goalId, amount } ] waiting for the next Home show
export const PLAYED_KEY = 'dibs.dibm.played' // { "<goalId>:<moment>": 1 } for the once-per-goal moments
export const PCT_KEY = 'dibs.dibm.pct' // { "<goalId>": percent 0..100 } last shown on the Home path (milestone pop)
export const DIBM_EVENT = 'dibs:dibmoment'

const local = () => { try { return globalThis.localStorage ?? null } catch { return null } }
const readJSON = (store, key, fb) => { try { const v = store.getItem(key); return v == null ? fb : (JSON.parse(v) ?? fb) } catch { return fb } }
const writeJSON = (store, key, v) => { try { store.setItem(key, JSON.stringify(v)) } catch { /* private mode: drop it */ } }
const ping = () => { try { if (typeof window !== 'undefined') window.dispatchEvent(new Event(DIBM_EVENT)) } catch { /* no window */ } }

// Add a moment to the queue. A once-per-goal moment already shown for its goal is skipped; an exact (moment, goal) pair
// already waiting is not duplicated. Fires DIBM_EVENT so a Home already on screen can take it. Never throws.
export function enqueueMoment(m, { goalId = null, amount = null, from = null, brand = null, msg = null } = {}, store = local()) {
  // Display only: a failure here must never break the flow that enqueued the moment (a deposit, a goal, a redeem), so
  // the whole body is guarded, not just the storage writes.
  try {
    if (!store || !MOMENTS[m]) return
    if (isOnce(m) && readJSON(store, PLAYED_KEY, {})[`${goalId}:${m}`]) return
    const q = readJSON(store, QUEUE_KEY, [])
    if (q.some((it) => it.m === m && it.goalId === goalId)) return
    const rec = { m, goalId, amount: amount == null ? null : amount }
    if (from != null) rec.from = from // v2.2 cp_moment: the friend id, so the line can name who chipped in (59c)
    if (brand != null) rec.brand = brand // v2.2.2 tg_moment: the brand key (the friend has no goal for it locally)
    if (msg != null) rec.msg = msg // v2.2.2 tg_moment: the owner's optional thanks message, shown in quotes
    q.push(rec)
    writeJSON(store, QUEUE_KEY, q)
    ping()
  } catch { /* the moment is lost, the flow is not */ }
}

// Take the queue when Home shows: pick the highest-priority moment, clear the whole queue (so the rest do not linger and
// a reload never replays), and remember a once-per-goal one as shown. Returns { m, goalId, amount, pose } or null.
export function takeMoment(store = local()) {
  if (!store) return null
  const q = readJSON(store, QUEUE_KEY, [])
  if (!q.length) return null
  const best = pickHighest(q)
  writeJSON(store, QUEUE_KEY, [])
  if (best && isOnce(best.m)) {
    const played = readJSON(store, PLAYED_KEY, {})
    played[`${best.goalId}:${best.m}`] = 1
    writeJSON(store, PLAYED_KEY, played)
  }
  return best ? { ...best, pose: poseOf(best.m) } : null
}

// Is a Dib moment waiting in the queue? Peeks without consuming, so the welcome back line (13b) can stand aside when a
// moment is about to play (the moment wins).
export function momentsQueued(store = local()) {
  if (!store) return false
  return readJSON(store, QUEUE_KEY, []).length > 0
}

// The milestone-path pop (step 4): which of 25/50/75/100 a goal crossed since Home last showed it, recorded so each pops
// once per goal and never again after a reload. First sight of a goal records its percent with no pop. Percent only
// climbs while saving; a flat or lower reading pops nothing.
export const PATH_MARKS = [25, 50, 75, 100]
export function takePathCrossings(goalId, percent, store = local()) {
  if (!store || !goalId) return []
  const now = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)))
  const map = readJSON(store, PCT_KEY, {})
  const prev = Number.isFinite(map[goalId]) ? map[goalId] : now // first sight: no pop
  const crossed = PATH_MARKS.filter((m) => prev < m && now >= m)
  if (map[goalId] !== now) { map[goalId] = now; writeJSON(store, PCT_KEY, map) }
  return crossed
}

// ---- Voice -----------------------------------------------------------------------------------------------------------
// /voice/dib-<moment>-<lang>.mp3, played once when a moment shows, only when Sound is on. A missing file must not make a
// sound OR a console error, so we only try to load moments listed as delivered. The designer's voice files are not in
// yet (only a generic "Dibs!" clip exists), so the set is empty and every moment is text only. Add a moment's key here
// when its three language files land in public/voice/. Never throws, never noisy.
export const VOICE_MOMENTS = new Set([])
export const momentVoiceUrl = (m, lang) => `/voice/dib-${m}-${lang}.mp3`

let current = null
export function stopMomentVoice() {
  if (!current) return
  try { current.pause(); current.removeAttribute('src'); current.load() } catch { /* already gone */ }
  current = null
}
export function playMomentVoice(m, lang) {
  try {
    if (soundOff() || !VOICE_MOMENTS.has(m) || typeof Audio === 'undefined') return
    stopMomentVoice()
    const a = new Audio(momentVoiceUrl(m, lang))
    a.preload = 'auto'
    current = a
    const p = a.play()
    if (p && typeof p.catch === 'function') p.catch(() => {}) // autoplay refused or missing file: text only, silent
  } catch { /* no Audio: text only */ }
}
