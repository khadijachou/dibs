// Leaderboards client (lib/boards.js): join/leave and read the two boards. Since v1.7.12 the app no longer reports
// deposits, so no transaction hash ever leaves the phone. The signed request path is exercised with a fake storage and
// a fetch spy, like friends.test.js.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { ed25519 } from '@noble/curves/ed25519.js'
import { config } from './config.js'
import * as boards from './boards.js'
import { refreshBoards, setBoards, clearQueue, getBoardsState, globalBoard, globalRows, rowAvatar } from './boards.js'

const hex = (u8) => Buffer.from(u8).toString('hex')
function fakeStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}

let fetchCalls, responses
beforeEach(() => {
  globalThis.localStorage = fakeStorage()
  config.friendsUrl = 'http://friends.test'
  fetchCalls = []
  responses = []
  globalThis.fetch = async (url, opts) => {
    const body = opts?.body ? JSON.parse(opts.body) : null
    fetchCalls.push({ url: String(url), body })
    const r = responses.length ? responses.shift() : { ok: true }
    return { status: 200, ok: true, json: async () => r }
  }
  const sk = ed25519.utils.randomSecretKey()
  localStorage.setItem('dibs.friends.key', hex(sk))
  localStorage.setItem('dibs.friends', JSON.stringify({ on: true, id: 'u1', code: 'DIBS-ABCD', name: 'A' }))
})

test('the deposit-reporting surface is gone: no hash ever leaves the phone', () => {
  // Every function that used to send a transaction hash was removed in v1.7.12.
  for (const name of ['queueDeposit', 'queueMonthDeposits', 'flushQueue', 'linkDepositAddress', 'lastReason', 'walletsLinked', 'onGlobal']) {
    assert.equal(boards[name], undefined, `${name} should be removed`)
  }
})

test('after a mock deposit landing, nothing is reported to the server', async () => {
  // v1.7.11 ran queueDeposit(hash) here; v1.7.12 reports nothing. Even with a leftover queue, no deposit POST happens.
  localStorage.setItem('dibs.boards', JSON.stringify({ friends: false, global: true }))
  localStorage.setItem('dibs.boardsQueue', JSON.stringify([{ tx: 'a'.repeat(64), at: Date.now() }]))
  // Simulate the launch path: clear any leftover queue. (Goal.jsx no longer calls into boards.js at all.)
  clearQueue()
  assert.equal(localStorage.getItem('dibs.boardsQueue'), null, 'the leftover queue is cleared once')
  assert.equal(fetchCalls.some((c) => c.url.includes('/v1/me/xp/deposit')), false, 'no deposit report is sent')
})

test('refreshBoards mirrors the server board choice locally', async () => {
  responses = [{ boards: { friends: true, global: false } }] // the GET /v1/me answer
  await refreshBoards()
  assert.deepEqual(getBoardsState(), { friends: true, global: false })
})

test('setBoards posts the choice and mirrors it; it never reports a deposit', async () => {
  localStorage.setItem('dibs.boards', JSON.stringify({ friends: false, global: false }))
  localStorage.setItem('dibs.boardsQueue', JSON.stringify([{ tx: 'b'.repeat(64), at: Date.now() }]))
  responses = [{ boards: { friends: false, global: true } }]
  await setBoards({ friends: false, global: true })
  assert.deepEqual(getBoardsState(), { friends: false, global: true })
  // Joining no longer flushes a deposit queue, so the only call is the board PUT.
  assert.equal(fetchCalls.length, 1)
  assert.ok(fetchCalls[0].url.includes('/v1/me/boards'))
  assert.equal(fetchCalls.some((c) => c.url.includes('/v1/me/xp/deposit')), false)
})

test('globalBoard reads the Global board', async () => {
  responses = [{ board: 'global', count: 0, top: [], me: null }]
  const d = await globalBoard()
  assert.equal(d.board, 'global')
  assert.ok(fetchCalls[0].url.includes('/v1/boards/global'))
})

test('globalRows lists every member when the server sends rows (v2.1.6)', () => {
  const data = {
    count: 3,
    top: [{ id: 'a', place: 1 }, { id: 'b', place: 2 }],
    me: { id: 'c', place: 3 },
    rows: [{ id: 'a', place: 1 }, { id: 'b', place: 2 }, { id: 'c', place: 3 }],
  }
  const out = globalRows(data)
  assert.equal(out.length, 3)
  assert.deepEqual(out.map((r) => r.id), ['a', 'b', 'c'])
  assert.ok(out.some((r) => r.id === 'c'), 'my row is in the full list, to be highlighted') // isMe = r.id === myId
})

test('globalRows falls back to top + me for an older server with no rows', () => {
  const data = {
    count: 42,
    top: [{ id: 'a', place: 1 }, { id: 'b', place: 2 }],
    me: { id: 'c', place: 9 }, // below the top
  }
  const out = globalRows(data)
  assert.deepEqual(out.map((r) => r.id), ['a', 'b', 'c']) // my row appended after the top
})

test('globalRows does not duplicate my row when I am already in the top (older server)', () => {
  const data = { top: [{ id: 'a', place: 1 }, { id: 'me', place: 2 }], me: { id: 'me', place: 2 } }
  const out = globalRows(data)
  assert.deepEqual(out.map((r) => r.id), ['a', 'me'])
})

test('globalRows is empty with no data', () => {
  assert.deepEqual(globalRows(null), [])
  assert.deepEqual(globalRows({}), [])
})

// rowAvatar (v2.1.8): which avatar a board row draws. Another person's row shows the animal id the server sent (a known
// animal), else the Dibs default identicon from their id. The viewer's own row always shows their own local choice.
test('rowAvatar: another row draws the animal the server sent', () => {
  assert.deepEqual(rowAvatar({ id: 'x', avatar: 'panda' }, {}), { animal: 'panda' })
  assert.deepEqual(rowAvatar({ id: 'x', avatar: 'fox' }, { isMe: false }), { animal: 'fox' })
})

test('rowAvatar: another row with no (or a non-animal) avatar falls back to the id identicon, as before', () => {
  assert.deepEqual(rowAvatar({ id: 'x' }, {}), { seed: true })
  assert.deepEqual(rowAvatar({ id: 'x', avatar: 'nimiq' }, {}), { seed: true }) // a Nimiq face never rides as an id
  assert.deepEqual(rowAvatar({ id: 'x', avatar: 'not-an-animal' }, {}), { seed: true })
})

test('rowAvatar: the viewer\'s own row always shows their own avatar (the local choice wins)', () => {
  // Own animal: drawn as that animal, even over whatever the server put on the row.
  assert.deepEqual(rowAvatar({ id: 'me', avatar: 'fox' }, { isMe: true, myAvatar: 'panda' }), { animal: 'panda' })
  // Own Nimiq face (or none): drawn from the viewer's own wallet, never the id identicon.
  assert.deepEqual(rowAvatar({ id: 'me' }, { isMe: true, myAvatar: 'nimiq' }), { own: true })
  assert.deepEqual(rowAvatar({ id: 'me' }, { isMe: true, myAvatar: null }), { own: true })
})
