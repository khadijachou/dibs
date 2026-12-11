// occasions.js: the holidays date, whole-day maths, the goal tags, and the promise that an occasion only presets the
// date and adds a local label (createGoal is called with the same arguments as a pill goal with the same days). Like
// startBy.test.js this pins a timezone (Node isolates each test file in its own process) so the whole-local-day maths
// is deterministic, and flips it for the DST case. Goals are built with the real lib/goals.js createGoal shape.
process.env.TZ = 'America/Toronto' // UTC-5, DST ends 1 Nov 2026 and starts 8 Mar 2026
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

const { createGoal, removeGoal } = await import('./goals.js')
const { holidaysDate, daysUntil, occasionDays, getTag, setTag, removeTag, OCCASIONS, tagLabelKey, birthdayDateOk, tomorrowYmd } = await import('./occasions.js')
const { addDays } = await import('./format.js')
const { makeT, DICTS } = await import('./i18n.js')

const ADDR = 'NQ00 TEST'
const ITEM = { id: 'steam-20', name: 'Steam gift card', detail: '20 USD', usd: 22.48, faceValue: '20' }
const noon = (y, m, d) => new Date(y, m, d, 12, 0, 0).getTime() // local noon, clear of any DST edge

test('OCCASIONS are gift, birthday, holidays', () => {
  assert.deepEqual(OCCASIONS, ['gift', 'birthday', 'holidays'])
})

test('holidaysDate: 24 Dec while 7+ days away, then 31 Dec, then null from 25 Dec, null off-season', () => {
  const dm = (d) => (d ? [d.getMonth(), d.getDate()] : null)
  assert.deepEqual(dm(holidaysDate(noon(2026, 10, 1))), [11, 24], '1 Nov -> 24 Dec')
  const d11 = holidaysDate(noon(2026, 11, 11))
  assert.deepEqual(dm(d11), [11, 24], '11 Dec -> 24 Dec')
  assert.equal(daysUntil(d11, noon(2026, 11, 11)), 13, '11 Dec is 13 days before 24 Dec')
  assert.deepEqual(dm(holidaysDate(noon(2026, 11, 17))), [11, 24], '17 Dec -> 24 Dec (exactly 7 days)')
  assert.deepEqual(dm(holidaysDate(noon(2026, 11, 18))), [11, 31], '18 Dec -> 31 Dec')
  assert.deepEqual(dm(holidaysDate(noon(2026, 11, 24))), [11, 31], '24 Dec -> 31 Dec')
  assert.equal(holidaysDate(noon(2026, 11, 25)), null, '25 Dec -> null')
  assert.equal(holidaysDate(noon(2027, 0, 5)), null, '5 Jan -> null (off-season)')
})

test('daysUntil counts whole local days across a DST change (round absorbs the 23 h day)', () => {
  // 7 Mar 2026 noon to 9 Mar 2026: clocks spring forward on 8 Mar, so one of the two days is only 23 h long.
  assert.equal(daysUntil('2026-03-09', noon(2026, 2, 7)), 2)
  assert.equal(daysUntil('2026-03-08', noon(2026, 2, 7)), 1)
})

test('occasionDays: holidays -> days to the holidays date, birthday -> days to the picked date, gift/none -> pills', () => {
  const now = noon(2026, 11, 11) // holidays date is 24 Dec, 13 days away
  assert.equal(occasionDays('holidays', { pillDays: 61, now }), 13)
  assert.equal(occasionDays('birthday', { picked: '2026-12-25', now }), 14)
  assert.equal(occasionDays('birthday', { picked: null, now }), null) // no date yet: Create stays disabled
  assert.equal(occasionDays('gift', { pillDays: 61, now }), 61)
  assert.equal(occasionDays(null, { pillDays: 14, now }), 14)
  assert.equal(occasionDays('holidays', { pillDays: 61, now: noon(2027, 0, 5) }), 61) // off-season: the pill value
})

const ymdOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

test('tomorrowYmd is the local day after today, across a month end', () => {
  assert.equal(tomorrowYmd(noon(2026, 5, 15)), '2026-06-16')
  assert.equal(tomorrowYmd(noon(2026, 5, 30)), '2026-07-01')
})

test('birthdayDateOk: only a real YYYY-MM-DD from tomorrow to one year ahead', () => {
  const now = noon(2026, 5, 15) // 15 June 2026, local noon
  const ahead = (n) => { const d = new Date(now); d.setDate(d.getDate() + n); return ymdOf(d) }
  assert.equal(birthdayDateOk(ahead(0), now), false, 'today is refused')
  assert.equal(birthdayDateOk(ahead(-1), now), false, 'yesterday is refused')
  assert.equal(birthdayDateOk(ahead(1), now), true, 'tomorrow is the first allowed day')
  assert.equal(birthdayDateOk(ahead(365), now), true, '365 days ahead is allowed')
  assert.equal(birthdayDateOk(ahead(366), now), false, '366 days ahead is too far')
  assert.equal(birthdayDateOk('', now), false, 'the empty string is refused')
  assert.equal(birthdayDateOk('not-a-date', now), false, 'garbage is refused')
  assert.equal(birthdayDateOk('2026-13-40', now), false, 'well-formed shape but not a real calendar day')
  assert.equal(birthdayDateOk(undefined, now), false, 'a non-string is refused')
})

test('birthdayDateOk reads local days near midnight in Africa/Tunis (UTC+1), not the UTC day', () => {
  const saved = process.env.TZ
  process.env.TZ = 'Africa/Tunis'
  try {
    // 23:30 UTC on 15 June is 00:30 on 16 June in Tunis: locally it is already the 16th (the UTC day is still the 15th).
    const past = Date.parse('2026-06-15T23:30:00Z')
    assert.equal(tomorrowYmd(past), '2026-06-17') // tomorrow is the 17th
    assert.equal(birthdayDateOk('2026-06-16', past), false) // the 16th is today in Tunis
    assert.equal(birthdayDateOk('2026-06-17', past), true) // the 17th is tomorrow
    // 22:30 UTC on 15 June is 23:30 on the 15th in Tunis: still the 15th locally.
    const eve = Date.parse('2026-06-15T22:30:00Z')
    assert.equal(birthdayDateOk('2026-06-16', eve), true) // the 16th is tomorrow
    assert.equal(birthdayDateOk('2026-06-15', eve), false) // the 15th is today
  } finally {
    process.env.TZ = saved // every later test runs back in America/Toronto
  }
})

test('a birthday becomes days only when the date is valid: today is refused, a valid date sets the day count', () => {
  const now = noon(2026, 5, 15)
  assert.equal(birthdayDateOk('2026-06-15', now), false) // today: not committed, Create stays disabled
  assert.equal(occasionDays('birthday', { picked: null, now }), null) // no date yet, no timeline
  assert.equal(birthdayDateOk('2026-06-20', now), true) // a valid date is committed
  assert.equal(occasionDays('birthday', { picked: '2026-06-20', now }), 5) // and turns into the whole-day count createGoal uses
})

test('tags: set, get, remove; only a real occasion is stored', () => {
  store.clear()
  assert.equal(getTag('g1'), null)
  setTag('g1', 'birthday')
  assert.equal(getTag('g1'), 'birthday')
  setTag('g1', 'nope') // not an occasion: ignored, the old value stays
  assert.equal(getTag('g1'), 'birthday')
  removeTag('g1')
  assert.equal(getTag('g1'), null)
})

test('bad JSON in dibs.goalTags does not throw', () => {
  store.clear()
  store.set('dibs.goalTags', '{not json')
  assert.equal(getTag('x'), null)
  assert.doesNotThrow(() => setTag('x', 'gift'))
  assert.equal(getTag('x'), 'gift')
})

test('removeGoal clears the goal tag', () => {
  store.clear()
  const g = createGoal(ADDR, { item: ITEM, targetNim: 10000, deadline: addDays(14) })
  setTag(g.id, 'gift')
  assert.equal(getTag(g.id), 'gift')
  removeGoal(ADDR, g.id) // an empty goal is deletable
  assert.equal(getTag(g.id), null)
  assert.equal(JSON.parse(store.get('dibs.goalTags'))[g.id], undefined)
})

test('a holidays goal made with N days calls createGoal with the same arguments as a pill goal with N days', () => {
  store.clear()
  const now = noon(2026, 11, 11) // 11 Dec: holidays date is 24 Dec
  const N = occasionDays('holidays', { pillDays: 61, now }) // the days the holidays preset feeds to the plan
  assert.equal(N, 13)
  // Plan computes deadline = addDays(dDays), dDays = N for the holidays preset, exactly as a pill goal with N days.
  const deadline = addDays(N)
  const common = { item: ITEM, targetNim: 5000, brand: null, nimUsd: 0.01 }
  const holiday = createGoal(ADDR, { ...common, deadline })
  setTag(holiday.id, 'holidays') // the only extra: a tag in its own key; the goal record is untouched
  const pill = createGoal(ADDR, { ...common, deadline })
  const strip = (g) => { const { id, createdAt, updatedAt, ...rest } = g; return rest }
  assert.deepEqual(strip(holiday), strip(pill)) // identical goal record: no new field, same deadline from the same N
  assert.equal(getTag(holiday.id), 'holidays')
  assert.equal(getTag(pill.id), null) // a pill goal carries no tag
})

test('tagLabelKey maps each occasion to its pill string key', () => {
  assert.equal(tagLabelKey('gift'), 'occ_tag_gift')
  assert.equal(tagLabelKey('birthday'), 'occ_bday')
  assert.equal(tagLabelKey('holidays'), 'occ_hol')
  assert.equal(tagLabelKey('nope'), null)
})

const OCC_KEYS = [
  'occ_title', 'occ_gift', 'occ_gift_sub', 'occ_bday', 'occ_bday_sub', 'occ_hol', 'occ_hol_sub',
  'occ_pick', 'occ_pick_hol', 'occ_pick_bday', 'occ_gift_line', 'occ_date_pick', 'occ_change', 'occ_other',
  'occ_date_min', 'occ_tag_gift', 'occ_clear',
]
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

test('every occ_ key is in en, fr and es with the same placeholders, no em dash, no "!"', () => {
  const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
  for (const k of OCC_KEYS) {
    const en = T.en(k)
    assert.ok(en && en !== k, `en missing ${k}`)
    const p = ph(en)
    for (const l of ['en', 'fr', 'es']) {
      const v = T[l](k)
      assert.ok(v && v !== k, `${l} missing ${k}`)
      assert.deepEqual(ph(v), p, `${k} ${l} placeholders`)
      assert.ok(!v.includes('—'), `${k} ${l} em dash`)
      assert.ok(!v.includes('!'), `${k} ${l} "!"`)
    }
  }
})

test('no stray occ_ key exists in one language but not another', () => {
  const keysOf = (d) => Object.keys(d).filter((k) => k.startsWith('occ_')).sort()
  assert.deepEqual(keysOf(DICTS.fr), keysOf(DICTS.en))
  assert.deepEqual(keysOf(DICTS.es), keysOf(DICTS.en))
})
