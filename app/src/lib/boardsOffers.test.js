// Join-the-leaderboard decisions and the two one-time offers (lib/boards.js, v1.9.0). Pure helpers and the
// dibs.boardsAsk state machine, exercised with a fake storage like boards.test.js. The React sheet calls these.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { config } from './config.js'
import {
  levelVisibilityForJoin, showGlobalSavers, armBoardsGoalOffer, boardsGoalOfferDue, markBoardsGoalShown,
  hideBoardsGoalOffer, setBoardsAskNever, getBoardsAsk, boardsLevelOfferDue, markBoardsLevelShown, __resetBoardsSession,
} from './boards.js'

function fakeStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}
// A goal at a given fraction of its target, with a status. progress = savedNim / targetNim (lib/goals.js).
const goal = (id, { pct = 0, status = 'saving' } = {}) => ({ id, status, targetNim: 100, deposits: [{ nim: pct * 100 }] })
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString()
const DAY = 86_400_000

beforeEach(() => {
  globalThis.localStorage = fakeStorage()
  config.friendsUrl = 'http://friends.test' // boards "configured"
  localStorage.setItem('dibs.boards', JSON.stringify({ friends: false, global: false })) // on no board
  localStorage.setItem('dibs.seen.burst', JSON.stringify([])) // as initBurst seeds at launch (no goal full before)
  __resetBoardsSession()
})

// ---- levelVisibilityForJoin: never lowers a wider setting ----------------------------------------------------

test('Share my level off leaves the level visibility as it is (null), whatever the boards', () => {
  for (const cur of ['off', 'friends', 'everyone']) {
    assert.equal(levelVisibilityForJoin(cur, { global: true, shareLevel: false }), null)
    assert.equal(levelVisibilityForJoin(cur, { global: false, shareLevel: false }), null)
  }
})

test('Share on with Global off sets friends; with Global on sets everyone', () => {
  assert.equal(levelVisibilityForJoin('off', { global: false, shareLevel: true }), 'friends')
  assert.equal(levelVisibilityForJoin('off', { global: true, shareLevel: true }), 'everyone')
  assert.equal(levelVisibilityForJoin('friends', { global: true, shareLevel: true }), 'everyone')
})

test('a wider setting is never lowered: everyone stays, friends is not lowered to friends', () => {
  assert.equal(levelVisibilityForJoin('everyone', { global: false, shareLevel: true }), null) // would be friends: refused
  assert.equal(levelVisibilityForJoin('everyone', { global: true, shareLevel: true }), null) // already everyone
  assert.equal(levelVisibilityForJoin('friends', { global: false, shareLevel: true }), null) // same width, no change
})

// ---- showGlobalSavers: the count rule (option A) -------------------------------------------------------------

test('the Global count shows only with Friends on and 10 savers or more', () => {
  assert.equal(showGlobalSavers(true, 10), true)
  assert.equal(showGlobalSavers(true, 42), true)
  assert.equal(showGlobalSavers(true, 9), false) // under 10: the plain sub
  assert.equal(showGlobalSavers(false, 100), false) // Friends off: no signed count
  assert.equal(showGlobalSavers(true, null), false) // no count yet
})

// ---- the Home offer: armed, shown once, 3-day window --------------------------------------------------------

test('a deposit to the first reached goal arms the Home offer, which is then due', () => {
  const goals = [goal('a', { pct: 1 }), goal('b', { pct: 0.4 })] // a just reached 100 %, no other reached
  armBoardsGoalOffer('a', goals)
  assert.equal(getBoardsAsk().goal, 'armed')
  assert.equal(boardsGoalOfferDue(), true)
})

test('not armed when another goal already reached 100 %, is ready, was bought or its burst played', () => {
  armBoardsGoalOffer('a', [goal('a', { pct: 1 }), goal('b', { pct: 1 })]) // another full goal
  assert.equal(getBoardsAsk().goal, undefined)
  armBoardsGoalOffer('a', [goal('a', { pct: 1 }), goal('c', { status: 'redeemed' })]) // a bought card before
  assert.equal(getBoardsAsk().goal, undefined)
  localStorage.setItem('dibs.seen.burst', JSON.stringify(['d'])) // d celebrated reaching 100 % earlier
  armBoardsGoalOffer('a', [goal('a', { pct: 1 }), goal('d', { pct: 0 })])
  assert.equal(getBoardsAsk().goal, undefined)
})

test('arming is one-time: an already shown offer (a date) or a never answer does not re-arm', () => {
  const shownAt = iso(1 * DAY)
  localStorage.setItem('dibs.boardsAsk', JSON.stringify({ goal: shownAt })) // already shown a day ago
  armBoardsGoalOffer('a', [goal('a', { pct: 1 })])
  assert.equal(getBoardsAsk().goal, shownAt) // unchanged: not reset to 'armed'
  localStorage.setItem('dibs.boardsAsk', JSON.stringify({ never: true }))
  armBoardsGoalOffer('a', [goal('a', { pct: 1 })])
  assert.equal(getBoardsAsk().goal, undefined) // never: still nothing armed
})

test('the Home offer is not due on a board, with never set, or with Friends not configured', () => {
  localStorage.setItem('dibs.boardsAsk', JSON.stringify({ goal: 'armed' }))
  localStorage.setItem('dibs.boards', JSON.stringify({ friends: true, global: false })) // joined
  assert.equal(boardsGoalOfferDue(), false)
  localStorage.setItem('dibs.boards', JSON.stringify({ friends: false, global: false }))
  assert.equal(boardsGoalOfferDue(), true)
  localStorage.setItem('dibs.boardsAsk', JSON.stringify({ goal: 'armed', never: true }))
  assert.equal(boardsGoalOfferDue(), false)
  localStorage.setItem('dibs.boardsAsk', JSON.stringify({ goal: 'armed' }))
  config.friendsUrl = '' // not configured
  assert.equal(boardsGoalOfferDue(), false)
})

test('the Home offer stays for 3 days from its first showing, then stops', () => {
  localStorage.setItem('dibs.boardsAsk', JSON.stringify({ goal: iso(2 * DAY) })) // shown 2 days ago
  assert.equal(boardsGoalOfferDue(), true)
  localStorage.setItem('dibs.boardsAsk', JSON.stringify({ goal: iso(4 * DAY) })) // shown 4 days ago
  assert.equal(boardsGoalOfferDue(), false)
})

test('markBoardsGoalShown stamps the first-shown date once (armed to a date)', () => {
  localStorage.setItem('dibs.boardsAsk', JSON.stringify({ goal: 'armed' }))
  markBoardsGoalShown()
  const stamped = getBoardsAsk().goal
  assert.notEqual(stamped, 'armed')
  assert.ok(Number.isFinite(Date.parse(stamped)))
  markBoardsGoalShown() // called again on a later render: the date does not move
  assert.equal(getBoardsAsk().goal, stamped)
})

test('Not now on the Home card ends the offer for good: persisted as dismissed, still off after a relaunch', () => {
  localStorage.setItem('dibs.boardsAsk', JSON.stringify({ goal: 'armed' }))
  markBoardsGoalShown()
  hideBoardsGoalOffer() // Not now
  assert.equal(getBoardsAsk().goal, 'dismissed') // persisted, not a session flag
  assert.equal(boardsGoalOfferDue(), false)
  __resetBoardsSession() // a fresh session (relaunch)
  assert.equal(boardsGoalOfferDue(), false) // still ended
})

test('Don’t ask again ends both offers, the Home card and the band link', () => {
  localStorage.setItem('dibs.boardsAsk', JSON.stringify({ goal: 'armed' }))
  setBoardsAskNever()
  assert.equal(getBoardsAsk().never, true)
  assert.equal(boardsGoalOfferDue(), false)
  assert.equal(boardsLevelOfferDue(), false)
})

// ---- the level-up band link: once, never in the Home-card session -------------------------------------------

test('the band link is due when configured, on no board, never unset, and not shown before', () => {
  assert.equal(boardsLevelOfferDue(), true)
  markBoardsLevelShown()
  assert.ok(Number.isFinite(Date.parse(getBoardsAsk().level)))
  assert.equal(boardsLevelOfferDue(), false) // one display per install
})

test('the band link is not due in the same session the Home card first showed', () => {
  localStorage.setItem('dibs.boardsAsk', JSON.stringify({ goal: 'armed' }))
  markBoardsGoalShown() // the Home card showed this session
  assert.equal(boardsLevelOfferDue(), false)
})

test('the band link is not due on a board or with never set', () => {
  localStorage.setItem('dibs.boards', JSON.stringify({ friends: false, global: true }))
  assert.equal(boardsLevelOfferDue(), false)
  localStorage.setItem('dibs.boards', JSON.stringify({ friends: false, global: false }))
  setBoardsAskNever()
  assert.equal(boardsLevelOfferDue(), false)
  assert.equal(boardsGoalOfferDue(), false)
})
