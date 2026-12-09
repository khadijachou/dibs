// startBy.js: the "Start unlocking by {date}" reminder, from the goal's date and status alone. Everything here is
// whole-local-day maths, so this file pins a timezone (Node isolates each test file in its own process) and also
// flips it to a second zone for the midnight-edge cases. Goals are built with the real lib/goals.js createGoal shape.
process.env.TZ = 'America/Toronto' // UTC-5, the default zone for the bulk of the file
import { test } from 'node:test'
import assert from 'node:assert/strict'

// goals.js keeps its ledger in localStorage: a Map-backed stand-in for node, as the other goals tests use.
const store = new Map()
const api = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}
globalThis.localStorage = new Proxy(api, {
  ownKeys: () => [...store.keys()],
  getOwnPropertyDescriptor: (t, k) => (store.has(k) ? { enumerable: true, configurable: true, value: store.get(k) } : Reflect.getOwnPropertyDescriptor(t, k)),
})

const { createGoal, updateGoal } = await import('./goals.js')
const { startUnlockBy, startDay, startDayForDays, localDate, SHOW_DAYS, LEAD_DAYS } = await import('./startBy.js')

const ADDR = 'NQ00 TEST'
const ITEM = { id: 'steam-20', name: 'Steam gift card', detail: '20 USD', usd: 22.48, faceValue: '20' }

// A 'YYYY-MM-DD' label for the local day `daysAway` from `now` (built from local parts, so it is DST-safe).
const p2 = (n) => String(n).padStart(2, '0')
function dayStr(now, daysAway) {
  const d = new Date(now)
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + daysAway)
  return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`
}
// A real saving goal whose date is `daysAway` local days from `now`. patch overrides status / deposits / targetNim.
function goalAt(now, daysAway, patch = {}) {
  const g = createGoal(ADDR, { item: ITEM, targetNim: 10000, deadline: dayStr(now, daysAway) })
  return Object.keys(patch).length ? updateGoal(ADDR, g.id, patch) : g
}

const NOW = new Date(2026, 11, 9, 12, 0, 0).getTime() // local noon, 9 Dec 2026

test('SHOW_DAYS is 14 and LEAD_DAYS is 2', () => {
  assert.equal(SHOW_DAYS, 14)
  assert.equal(LEAD_DAYS, 2)
})

test('goal date more than SHOW_DAYS away: no row (15 days), shown at 14', () => {
  assert.equal(startUnlockBy(goalAt(NOW, 15), NOW), null)
  const r = startUnlockBy(goalAt(NOW, 14), NOW)
  assert.equal(r.state, 'by')
  assert.equal(r.daysToBy, 12) // 14 - LEAD_DAYS
})

test('state and daysToBy across the window: by / today / passed', () => {
  // date 3 days away: start day 1 day away -> by
  assert.deepEqual(pick(startUnlockBy(goalAt(NOW, 3), NOW)), { state: 'by', daysToBy: 1 })
  // date 2 days away: start day is today
  assert.deepEqual(pick(startUnlockBy(goalAt(NOW, 2), NOW)), { state: 'today', daysToBy: 0 })
  // date 1 day away: start day was yesterday -> passed
  assert.deepEqual(pick(startUnlockBy(goalAt(NOW, 1), NOW)), { state: 'passed', daysToBy: -1 })
  // date today: start day two days ago -> passed
  assert.deepEqual(pick(startUnlockBy(goalAt(NOW, 0), NOW)), { state: 'passed', daysToBy: -2 })
  // date 3 days past: still shown, passed (also past the goal's date)
  assert.deepEqual(pick(startUnlockBy(goalAt(NOW, -3), NOW)), { state: 'passed', daysToBy: -5 })
})

test('date and goalDate are local midnights; goalDate is the goal day, date is LEAD_DAYS before', () => {
  const r = startUnlockBy(goalAt(NOW, 10), NOW)
  assert.equal(r.goalDate.getHours(), 0)
  assert.equal(r.date.getHours(), 0)
  assert.equal(r.goalDate.getDate(), 19) // 9 + 10
  assert.equal(r.date.getDate(), 17) // 19 - LEAD_DAYS
})

test("localDate reads 'YYYY-MM-DD' as a LOCAL day, never UTC-shifted", () => {
  const d = localDate('2026-12-09')
  assert.equal(d.getFullYear(), 2026)
  assert.equal(d.getMonth(), 11)
  assert.equal(d.getDate(), 9) // new Date('2026-12-09') would be the 8th here (UTC parse in UTC-5)
  assert.equal(d.getHours(), 0)
  // The date part of a full ISO deadline is read the same way.
  assert.equal(localDate('2026-12-09T18:30:00.000Z').getDate(), 9)
})

test('startDay is the goal day minus LEAD_DAYS, local', () => {
  const g = goalAt(NOW, 10)
  const s = startDay(g)
  assert.equal(s.getDate(), 17)
  assert.equal(s.getHours(), 0)
})

test('every non-saving status returns null, even with a near date', () => {
  for (const status of ['unlocking', 'ready', 'bought', 'withdrawn', 'redeemed']) {
    assert.equal(startUnlockBy(goalAt(NOW, 3, { status }), NOW), null, status)
  }
})

test('a goal at 100% but still saving returns a state', () => {
  const g = goalAt(NOW, 5, { deposits: [{ nim: 10000, at: new Date(NOW).toISOString() }] })
  const r = startUnlockBy(g, NOW)
  assert.equal(r.state, 'by') // start day 3 days away; progress is ignored
})

test('startDayForDays: the start day for a goal made today with Plan days', () => {
  const s = startDayForDays(14, NOW)
  assert.equal(s.getDate(), 21) // 9 + 14 - LEAD_DAYS
  assert.equal(s.getHours(), 0)
})

// Midnight edges: the count is whole-local-day, so the time of day inside a local day never shifts it, in a
// negative-offset zone (Toronto) or a positive one (Paris).
for (const tz of ['America/Toronto', 'Europe/Paris']) {
  test(`midnight edge, whole days only (${tz})`, () => {
    process.env.TZ = tz
    const justAfterMidnight = new Date(2026, 11, 9, 0, 0, 30).getTime()
    const justBeforeMidnight = new Date(2026, 11, 9, 23, 59, 30).getTime()
    for (const now of [justAfterMidnight, justBeforeMidnight]) {
      // date 2 days away -> start day today, both ends of the day
      assert.deepEqual(pick(startUnlockBy(goalAt(now, 2), now)), { state: 'today', daysToBy: 0 }, `${tz} today`)
      // date 1 day away -> start day yesterday
      assert.deepEqual(pick(startUnlockBy(goalAt(now, 1), now)), { state: 'passed', daysToBy: -1 }, `${tz} passed`)
    }
    // localDate stays on its own day in this zone too
    assert.equal(localDate('2026-12-09').getDate(), 9, `${tz} localDate`)
    process.env.TZ = 'America/Toronto'
  })
}

function pick(r) {
  return { state: r.state, daysToBy: r.daysToBy }
}
