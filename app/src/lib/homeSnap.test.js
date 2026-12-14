// Instant Home snapshot (lib/homeSnap.js): written today = usable; yesterday = null; bad JSON = null; onboarded gate.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { writeSnap, readSnap, useInstantHome, _clearSnap } from './homeSnap.js'

function fakeStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}
beforeEach(() => { globalThis.localStorage = fakeStorage() })

const NOON = new Date(2026, 11, 14, 12, 0).getTime()
const GOOD = { balance: 51234, fiatRate: 0.0012, earned: 42.5, weeks: 6 }

test('written today is usable', () => {
  writeSnap({ ...GOOD, at: new Date(2026, 11, 14, 8, 30).getTime() })
  const snap = readSnap(NOON)
  assert.ok(snap)
  assert.equal(snap.balance, 51234)
  assert.equal(snap.weeks, 6)
})

test('written yesterday 23:59 is null', () => {
  writeSnap({ ...GOOD, at: new Date(2026, 11, 13, 23, 59).getTime() })
  assert.equal(readSnap(NOON), null)
})

test('bad JSON is null', () => {
  localStorage.setItem('dibs.homeSnap', '{not json')
  assert.equal(readSnap(NOON), null)
})

test('a non-number field is null', () => {
  localStorage.setItem('dibs.homeSnap', JSON.stringify({ ...GOOD, at: NOON, balance: 'x' }))
  assert.equal(readSnap(NOON), null)
})

test('a partial write never overwrites a good snapshot', () => {
  writeSnap({ ...GOOD, at: new Date(2026, 11, 14, 8, 30).getTime() })
  writeSnap({ balance: null, fiatRate: 0.0012, earned: 1, weeks: 1, at: NOON })
  assert.equal(readSnap(NOON).balance, 51234)
})

test('useInstantHome: true only when onboarded and a same-day snapshot exists', () => {
  assert.equal(useInstantHome({ onboarded: true, now: NOON }), false) // nothing saved
  writeSnap({ ...GOOD, at: new Date(2026, 11, 14, 8, 30).getTime() })
  assert.equal(useInstantHome({ onboarded: true, now: NOON }), true)
  assert.equal(useInstantHome({ onboarded: false, now: NOON }), false) // not onboarded
  _clearSnap()
  assert.equal(useInstantHome({ onboarded: true, now: NOON }), false)
})
