// no-share-xp (v2.1.7): sharing earns nothing from now on. navigator.share resolves as soon as a target app is picked,
// not when the post is made (Aziz saw it on 2.1.5: pick X, cancel the post, XP still given), so the app cannot tell a
// real share from a cancelled one. Decision: no XP from sharing. The share itself (poster, sheet, fallback) still runs;
// it records no new share XP and no new Spread the word badge. XP already earned stays: old sharedIds still pay their
// share XP, and an existing spread badge still counts. This test pins the new wiring in App.jsx and the two surfaces
// that described share XP (the "How to earn XP" list and the Share your month button), and checks the lib guarantees.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}

const { isShared, evaluate } = await import('./badges.js')
const { getSharedIds, xpEvents, XP } = await import('./xp.js')

const SRC = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, SRC), 'utf8')
const shareXp = () => xpEvents({ sharedIds: getSharedIds() }).filter((e) => e.kind === 'share').reduce((s, e) => s + e.xp, 0)

beforeEach(() => store.clear())

// The app no longer writes anything when a share finishes: recordShare only refreshes the badge view, and the share
// flow calls neither addSharedId (share XP) nor setShared (the Spread the word flag).
test('App.jsx records no new share XP and no new Spread the word (no addSharedId, no setShared)', () => {
  const app = read('App.jsx')
  assert.ok(!app.includes('addSharedId'), 'the share flow no longer writes a sharedId (no new share XP)')
  assert.ok(!app.includes('setShared'), 'the share flow no longer sets the Spread the word flag')
})

// With nothing writing the flag, a phone that never shared before this build can never earn Spread the word.
test('a phone with no share history never earns Spread the word', () => {
  assert.equal(isShared(), false)
  assert.equal(evaluate({ shared: isShared() }).some((b) => b.id === 'spread'), false)
})

// XP never goes down: the ledger still counts every sharedId written before this build, and a spread flag already on the
// phone still earns/keeps its badge.
test('XP already earned stays: old sharedIds still pay and an existing spread badge still counts', () => {
  store.set('dibs.badges.sharedIds', JSON.stringify([
    { id: 'first', at: '2026-11-01T00:00:00.000Z' },
    { id: 'month:2026-11', at: '2026-11-02T00:00:00.000Z' },
  ]))
  store.set('dibs.badges.shared', '1')
  assert.equal(getSharedIds().length, 2)
  assert.equal(shareXp(), 2 * XP.share) // both old entries still pay
  assert.equal(isShared(), true)
  assert.equal(evaluate({ shared: isShared() }).some((b) => b.id === 'spread'), true)
})

// The "How to earn XP" list (screens/Profile.jsx) no longer has a share row.
test('How to earn XP has no share row', () => {
  assert.ok(!read('screens/Profile.jsx').includes('xp_r_share'), 'the share row is gone from XP_ROWS')
})

// No share button advertises XP: the Share your month button reads just "Share" (share_plain), never the old +30 XP label.
test('no share button shows XP', () => {
  const sm = read('components/ShareMonth.jsx')
  assert.ok(!sm.includes('share_month_go'), 'the +30 XP month-share label is gone')
  assert.ok(sm.includes("t('share_plain')"), 'the month-share button reads just "Share"')
  // The +30 XP string itself is gone from i18n.
  assert.ok(!read('lib/i18n.js').includes('share_month_go'), 'the +30 XP string is removed from i18n')
})
