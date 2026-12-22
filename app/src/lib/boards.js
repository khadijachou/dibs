// Leaderboards client (v1.7): join and leave the boards and read them. Built on the Friends client (lib/friends.js) for
// the signed requests. The Friends board ranks by Profile XP; the Global board ranks by level (v1.7.12). The app no
// longer reports deposits: no transaction hash ever leaves the phone for leaderboards.
import { config } from './config.js'
import { request, requestSeq, isOn } from './friends.js'
import { progress, isSavingGoal } from './goals.js'
import { burstSeen } from './seen.js'
import { isAvatarKey } from './avatars.js'

const K = {
  state: 'dibs.boards', // { friends: bool, global: bool } local mirror of the server choice
  queue: 'dibs.boardsQueue', // left over deposit hashes from before v1.7.12; cleared once and never written again
  cardHidden: 'dibs.boardsCardHidden', // '1' once the Profile card's "Not now" was tapped
  ask: 'dibs.boardsAsk', // the one-time offers (v1.9.0): { goal: 'armed' | <ISO first shown>, level: <ISO band shown>, never: true }
}
export const BOARDS_EVENT = 'dibs:boards'

const readJSON = (k, fb = null) => { try { const v = localStorage.getItem(k); return v == null ? fb : JSON.parse(v) } catch { return fb } }
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } }
const readStr = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const writeStr = (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }
const notify = () => { try { window.dispatchEvent(new Event(BOARDS_EVENT)) } catch { /* no window */ } }

// Boards only exist when Friends is configured and on.
export const enabled = () => Boolean(config.friendsUrl)
export const getBoardsState = () => { const s = readJSON(K.state, null); return s && typeof s === 'object' ? s : null }
export const onAnyBoard = () => { const s = getBoardsState(); return Boolean(s && (s.friends || s.global)) }
export const cardHidden = () => readStr(K.cardHidden) === '1'
export const hideCard = () => { writeStr(K.cardHidden, '1'); notify() }
// Called when Friends is turned off / deleted: forget the local board state (the server already dropped it).
export const clearBoards = () => { try { for (const k of [K.state, K.queue, K.cardHidden, 'dibs.boardsLastReason', 'dibs.boardsWallets']) localStorage.removeItem(k) } catch { /* ignore */ } }
// Drop any deposit hashes left over from before v1.7.12 (the app no longer reports deposits). Called once at launch.
export const clearQueue = () => { try { localStorage.removeItem(K.queue) } catch { /* ignore */ } }

// ---- join / leave -------------------------------------------------------------------------------------------

// Set the board choice on the server and mirror it locally. Throws like any signed request.
export async function setBoards({ friends, global }) {
  const out = await request('PUT', '/v1/me/boards', { friends: Boolean(friends), global: Boolean(global) })
  const next = out?.boards || { friends: Boolean(friends), global: Boolean(global) }
  writeJSON(K.state, next)
  notify()
  return next
}

// Refresh the local mirror from the server (GET /v1/me carries the board choice). Quiet: never throws to the caller.
export async function refreshBoards() {
  if (!isOn() || !config.friendsUrl) return null
  try {
    const me = await request('GET', '/v1/me')
    if (me?.boards) { writeJSON(K.state, me.boards); notify() }
    return me?.boards || null
  } catch { return null }
}

// ---- reading the boards -------------------------------------------------------------------------------------
export const friendsBoard = () => requestSeq('GET', '/v1/boards/friends')
export const globalBoard = () => requestSeq('GET', '/v1/boards/global')

// The Global board rows the screen renders (v2.1.6): the full ranked list when the server sends `rows`; otherwise the
// top 5 plus my own row appended when it is below the top (an older server, which only sends top + me). My row carries
// my id, so the screen highlights it wherever it falls in the list. Pure, so it can be tested without the DOM.
export function globalRows(data) {
  if (!data) return []
  if (Array.isArray(data.rows)) return data.rows
  const top = Array.isArray(data.top) ? data.top : []
  const mine = data.me
  if (mine && !top.some((r) => r.id === mine.id)) return [...top, mine]
  return top
}

// The avatar a board row should draw (v2.1.8), as a tiny descriptor so Boards.jsx and the tests agree. The viewer's own
// row always shows their own avatar: `myAvatar` is the local choice, an animal id drawn as that animal, or anything else
// (a Nimiq Pay face, or none) drawn from the viewer's own wallet ({ own: true }). Another person's row shows the animal
// id the server put on it when it is a known animal ({ animal }); otherwise the Dibs default, the identicon seeded from
// their id ({ seed: true }), exactly as before. Pure: no picture and no wallet address is ever carried on a row.
export function rowAvatar(row, { isMe = false, myAvatar = null } = {}) {
  const animal = (k) => typeof k === 'string' && k !== 'nimiq' && isAvatarKey(k)
  if (isMe) return animal(myAvatar) ? { animal: myAvatar } : { own: true }
  return animal(row?.avatar) ? { animal: row.avatar } : { seed: true }
}

// ---- join-the-leaderboard decisions (v1.9.0), pure so they can be tested without the sheet -------------------
const LEVEL_VIS_RANK = { off: 0, friends: 1, everyone: 2 }
// The level visibility to set when joining with "Share my level" on: everyone with the Global board, else friends, but
// never lowering a wider setting. Returns null when nothing should change (Share off, or the current setting is already
// as wide or wider). current is the member's current visibility.level.
export function levelVisibilityForJoin(current, { global, shareLevel }) {
  if (!shareLevel) return null
  const want = global ? 'everyone' : 'friends'
  return (LEVEL_VIS_RANK[want] || 0) > (LEVEL_VIS_RANK[current] || 0) ? want : null
}
// Whether the Global switch sub shows the live saver count ("By level · {n} savers"): only with Friends on (a signed
// read is possible) and 10 savers or more (option A). Under 10, Friends off, or no count: the plain "By level" sub.
export const showGlobalSavers = (friendsOn, count) => Boolean(friendsOn) && typeof count === 'number' && count >= 10

// ---- the one-time board offers (v1.9.0) ---------------------------------------------------------------------
// Two gentle, once-per-install nudges to the leaderboards: a quiet Home card after the first goal is reached, and a
// link on the first level-up band. State lives in dibs.boardsAsk; see the spec. These flags are never cleared by
// turning Friends off, leaving the boards, or the Profile card's Not now; joining a board ends both offers (the due
// checks require onAnyBoard() to be false). The Profile card and the Leaderboards row ignore these flags.
const DAY_MS = 86_400_000
let homeOfferShownSession = false // the Home card first showed this session: suppresses the band link this session

export const getBoardsAsk = () => { const a = readJSON(K.ask, null); return a && typeof a === 'object' ? a : {} }
const writeAsk = (next) => { writeJSON(K.ask, next); notify() }
export const boardsAskNever = () => Boolean(getBoardsAsk().never)
export const setBoardsAskNever = () => writeAsk({ ...getBoardsAsk(), never: true })

// Arm the Home offer when a deposit this session takes a goal to 100 % for the first time on this device. goalId is the
// goal that just reached 100 %; goals is the whole ledger. Not armed when any other goal has already reached 100 %
// (full now, ready, bought, withdrawn, or its burst already played — which includes goals full before this version,
// seeded by initBurst), when the offer was already armed or shown, or when the user said never.
export function armBoardsGoalOffer(goalId, goals) {
  const ask = getBoardsAsk()
  if (ask.never || ask.goal) return
  const reachedBefore = (g) => g.id !== goalId && isSavingGoal(g)
    && (progress(g) >= 1 || g.status === 'ready' || g.status === 'redeemed' || g.status === 'withdrawn' || burstSeen(g.id))
  if (Array.isArray(goals) && goals.some(reachedBefore)) return
  writeAsk({ ...ask, goal: 'armed' })
}

// The Home offer card shows when armed (or within 3 days of its first showing), Friends is configured, the phone is on
// no board, and never is not set. Answered (Not now stamps 'dismissed') or past 3 days: not due any more.
export function boardsGoalOfferDue() {
  if (!enabled() || onAnyBoard()) return false
  const ask = getBoardsAsk()
  if (ask.never || !ask.goal || ask.goal === 'dismissed') return false
  if (ask.goal === 'armed') return true
  const at = Date.parse(ask.goal)
  return Number.isFinite(at) && Date.now() - at < 3 * DAY_MS
}
// Called when the Home card is first rendered: stamp the first-shown date (one display per flag) and mark the session.
export function markBoardsGoalShown() {
  homeOfferShownSession = true
  const ask = getBoardsAsk()
  if (ask.goal && ask.goal !== 'armed') return
  writeAsk({ ...ask, goal: new Date().toISOString() })
}
// Not now on the Home card ends that offer for good (persisted), unlike the Profile card's session-free Not now. The
// level-up band link is a separate offer and is unaffected; Don't ask again (setBoardsAskNever) ends both.
export const hideBoardsGoalOffer = () => writeAsk({ ...getBoardsAsk(), goal: 'dismissed' })

// The level-up band link shows on the first level-up band after this version when Friends is configured, the phone is
// on no board, never is not set, the link was not shown before (dibs.boardsAsk.level), and the Home card did not first
// show this session.
export function boardsLevelOfferDue() {
  if (!enabled() || onAnyBoard() || homeOfferShownSession) return false
  const ask = getBoardsAsk()
  return !ask.never && !ask.level
}
// Called when the band link is displayed: counts as asked (one display for the life of the install).
export function markBoardsLevelShown() {
  const ask = getBoardsAsk()
  if (ask.level) return
  writeAsk({ ...ask, level: new Date().toISOString() })
}
// Test hook only (never called by the app): reset the session-only flag, which is not persisted.
export const __resetBoardsSession = () => { homeOfferShownSession = false }
