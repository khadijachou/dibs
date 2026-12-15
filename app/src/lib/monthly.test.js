import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}
const {
  MONTHLY_TARGET, MONTHLY_XP, monthKey, monthCount, monthState, settleMonthly, getMonthly,
  longMonth, upperMonth, tagMonth, frDeMonth, subMonth, lastOfMonth,
} = await import('./monthly.js')
const { dayKey } = await import('./xp.js')

beforeEach(() => store.clear())

// A local time in a given month (month is 0-based like Date). Day 15, noon, away from any edge.
const at = (y, m, d = 15, h = 12) => new Date(y, m, d, h).getTime()
const iso = (ms) => new Date(ms).toISOString()
// Write a day record (dibs.daily.days) with `quests` real quests done, keyed by its local day.
const putDay = (ms, quests) => {
  const days = JSON.parse(localStorage.getItem('dibs.daily.days') || '{}')
  days[dayKey(ms)] = { xp: 0, quests, full: false, add: false }
  localStorage.setItem('dibs.daily.days', JSON.stringify(days))
}
const putWeekly = (ms) => {
  const done = JSON.parse(localStorage.getItem('dibs.quests.done') || '[]')
  done.push({ week: '2026-x', id: 'round', at: iso(ms) })
  localStorage.setItem('dibs.quests.done', JSON.stringify(done))
}
const daysObj = () => JSON.parse(localStorage.getItem('dibs.daily.days') || '{}')
const weeklyArr = () => JSON.parse(localStorage.getItem('dibs.quests.done') || '[]')

test('constants', () => {
  assert.equal(MONTHLY_TARGET, 20)
  assert.equal(MONTHLY_XP, 50)
})

test('monthKey is local YYYY-MM', () => {
  assert.equal(monthKey(at(2026, 11, 1)), '2026-12')
  assert.equal(monthKey(at(2027, 0, 1)), '2027-01')
})

test('the check-in never counts: a day with no real quests is 0', () => {
  // A day record with quests: 0 (the check-in only) contributes nothing.
  putDay(at(2026, 11, 3), 0)
  assert.equal(monthCount({ days: daysObj(), now: at(2026, 11, 20) }), 0)
})

test('real daily quests across a month boundary go to the right month', () => {
  putDay(at(2026, 11, 31, 23, 30), 2) // 31 Dec 23:30 local -> December
  putDay(at(2027, 0, 1, 0, 10), 3) // 1 Jan 00:10 local -> January
  assert.equal(monthCount({ days: daysObj(), now: at(2026, 11, 15) }), 2)
  assert.equal(monthCount({ days: daysObj(), now: at(2027, 0, 15) }), 3)
})

test('the quest of the week counts in the month it was completed', () => {
  putWeekly(at(2026, 11, 20)) // completed in December
  assert.equal(monthCount({ days: {}, weeklyDone: weeklyArr(), now: at(2026, 11, 2) }), 1)
  assert.equal(monthCount({ days: {}, weeklyDone: weeklyArr(), now: at(2027, 0, 2) }), 0)
})

test('monthState: 21 is done, nothing more; a new month starts at 0', () => {
  putDay(at(2026, 11, 10), 21)
  const dec = monthState({ days: daysObj(), monthly: {}, now: at(2026, 11, 28) })
  assert.deepEqual([dec.key, dec.count, dec.target, dec.done, dec.rewarded], ['2026-12', 21, 20, true, false])
  const jan = monthState({ days: daysObj(), monthly: {}, now: at(2027, 0, 2) })
  assert.deepEqual([jan.key, jan.count, jan.done], ['2027-01', 0, false])
})

test('monthState.rewarded reflects the marker', () => {
  putDay(at(2026, 11, 10), 20)
  assert.equal(monthState({ days: daysObj(), monthly: {}, now: at(2026, 11, 28) }).rewarded, false)
  assert.equal(monthState({ days: daysObj(), monthly: { '2026-12': { at: iso(at(2026, 11, 28)) } }, now: at(2026, 11, 28) }).rewarded, true)
})

test('settleMonthly: rewards once, then is a no-op; reopening is a no-op', () => {
  putDay(at(2026, 11, 10), 20)
  const now = at(2026, 11, 28)
  assert.equal(settleMonthly(now), '2026-12') // first call grants
  assert.ok(getMonthly()['2026-12']) // marker written first
  assert.equal(settleMonthly(now), null) // second call: already rewarded
  assert.equal(settleMonthly(at(2026, 11, 29)), null) // reopen later the same month: still a no-op
})

test('settleMonthly: 21+ changes nothing once rewarded', () => {
  putDay(at(2026, 11, 10), 20)
  assert.equal(settleMonthly(at(2026, 11, 20)), '2026-12')
  putDay(at(2026, 11, 21), 5) // now 25 for the month
  assert.equal(settleMonthly(at(2026, 11, 22)), null)
})

test('settleMonthly: under target grants nothing', () => {
  putDay(at(2026, 11, 10), 19)
  assert.equal(settleMonthly(at(2026, 11, 20)), null)
  assert.deepEqual(getMonthly(), {})
})

test('settleMonthly: a failing storage write grants nothing (never twice)', () => {
  putDay(at(2026, 11, 10), 20)
  const real = globalThis.localStorage.setItem
  globalThis.localStorage.setItem = (k) => { if (k === 'dibs.monthly') throw new Error('blocked'); return real(k) }
  try {
    assert.equal(settleMonthly(at(2026, 11, 20)), null)
  } finally { globalThis.localStorage.setItem = real }
  assert.deepEqual(getMonthly(), {}) // nothing stored
})

test('settleMonthly: a fresh month starts over at 0 and can be rewarded again', () => {
  putDay(at(2026, 11, 10), 20)
  assert.equal(settleMonthly(at(2026, 11, 20)), '2026-12')
  putDay(at(2027, 0, 5), 20)
  assert.equal(settleMonthly(at(2027, 0, 20)), '2027-01')
})

test('month names: long, upper, and the three-letter tag', () => {
  assert.equal(longMonth('2026-12', 'en'), 'December')
  assert.equal(longMonth('2026-12', 'fr'), 'décembre')
  assert.equal(longMonth('2026-12', 'es'), 'diciembre')
  assert.equal(upperMonth('2026-12', 'en'), 'DECEMBER')
  assert.equal(tagMonth('2026-12', 'en'), 'DEC')
  assert.equal(tagMonth('2026-12', 'fr'), 'DÉC')
  assert.equal(tagMonth('2026-12', 'es'), 'DIC')
  // No dot ever survives in the tag.
  for (const lang of ['en', 'fr', 'es']) for (let m = 1; m <= 12; m++) {
    assert.ok(!tagMonth(`2026-${String(m).padStart(2, '0')}`, lang).includes('.'), `${lang} ${m}`)
  }
})

test('French elision: "de" before a consonant, "d\'" before a vowel month', () => {
  assert.equal(frDeMonth('2026-12'), 'de décembre') // d is a consonant
  assert.equal(frDeMonth('2026-04'), "d'avril")
  assert.equal(frDeMonth('2026-08'), "d'août")
  assert.equal(frDeMonth('2026-10'), "d'octobre")
  assert.equal(frDeMonth('2026-01'), 'de janvier')
  // subMonth folds this in for fr only; en and es pass the plain long month.
  assert.equal(subMonth('2026-04', 'fr'), "d'avril")
  assert.equal(subMonth('2026-12', 'en'), 'December')
  assert.equal(subMonth('2026-12', 'es'), 'diciembre')
})

test('lastOfMonth is the final calendar day', () => {
  assert.equal(lastOfMonth('2026-12').getDate(), 31)
  assert.equal(lastOfMonth('2026-02').getDate(), 28)
  assert.equal(lastOfMonth('2026-04').getDate(), 30)
})
