// Dibs 2.0 part 23 "Your year with Dibs" redraw: a display-only, poster-redraw change. This guards that the data and the
// rules did NOT move with the look: yearRecap() still returns the same output for the fixed Lab samples, the share poster
// still draws no personal field, the recap window and dibs.yearSeen are unchanged, and the two new chip strings exist in
// all three languages with no em dash and no "!". TZ pinned so the year-boundary dates are the same everywhere.
process.env.TZ = 'Europe/Paris'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { labYearSamples } from './labYearSample.js'
import { yearRecap, recapWindow } from './yearRecap.js'
import { makeT } from './i18n.js'

const NOW = new Date(2026, 11, 28, 12).getTime() // 28 Dec 2026, inside the window
const sample = (id) => labYearSamples(NOW).find((s) => s.id === id).inputs

// The output captured before the part-23 redraw. yearRecap() is display data, so it must come out byte-for-byte the same.
const FULL = { year: 2026, saved: 25500, months: [0, 0, 3000, 4000, 4500, 0, 7000, 3000, 0, 2200, 1800, 0], best: 6, made: 4, reached: 2, runWeeks: 1, firstGoalAt: '2026-03-10T11:00:00.000Z', cards: [{ brandKey: 'steam', name: 'Steam gift card', value: '20 USD', at: '2026-06-15T14:00:00.000Z' }, { brandKey: 'apple', name: 'Apple gift card', value: '50 USD', at: '2026-09-20T09:00:00.000Z' }], giftsSent: [{ name: 'Sami' }], liveGoal: null, pool: 38.4, badges: ['first', 'planted', 'growing', 'halfway', 'dibs', 'sprout'], cardsShown: ['saved', 'cards', 'pool', 'share'] }
const THIN = { year: 2026, saved: 1200, months: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1200], best: 11, made: 1, reached: 0, runWeeks: 1, firstGoalAt: '2026-12-07T11:00:00.000Z', cards: [], giftsSent: [], liveGoal: { brandKey: 'steam', name: 'Steam gift card', value: '20 USD', saved: 1200, target: 10000, firstDepositAt: '2026-12-09T11:00:00.000Z' }, pool: null, badges: [], cardsShown: ['saved', 'cards', 'share'] }

test('yearRecap() output is unchanged for the fixed full-year and thin-year samples', () => {
  assert.deepEqual(yearRecap(sample('full-year')), FULL)
  assert.deepEqual(yearRecap(sample('thin-year')), THIN)
})

test('the new chip strings exist in en, fr and es with no em dash and no "!"', () => {
  const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
  for (const k of ['yr_chip_badges', 'yr_chip_badges_one']) {
    for (const l of ['en', 'fr', 'es']) {
      const v = T[l](k)
      assert.ok(v && v !== k, `${l} missing ${k}`)
      assert.ok(!v.includes('—'), `${k} ${l} em dash`)
      assert.ok(!v.includes('!'), `${k} ${l} "!"`)
    }
  }
  // The count placeholder lives on the plural key only (the "1 badge" singular spells the one out).
  assert.ok(T.en('yr_chip_badges').includes('{n}') && T.fr('yr_chip_badges').includes('{n}') && T.es('yr_chip_badges').includes('{n}'))
  for (const l of ['en', 'fr', 'es']) assert.ok(!makeT(l)('yr_chip_badges_one').includes('{n}'), `${l} singular has no {n}`)
})

test('drawYearPoster draws no address, code, email or name field', () => {
  const src = readFileSync(new URL('./poster.js', import.meta.url), 'utf8')
  const start = src.indexOf('export async function drawYearPoster')
  const end = src.indexOf('export const yearShareText', start)
  assert.ok(start > 0 && end > start, 'drawYearPoster was found')
  const body = src.slice(start, end)
  for (const bad of [/\baddress\b/i, /\bemail\b/i, /\bcode\b/i, /\bname\b/i]) {
    assert.ok(!bad.test(body), `drawYearPoster references ${bad}`)
  }
})

test('the recap window (26 Dec to 15 Jan) and the dibs.yearSeen key are unchanged', () => {
  const on = (y, mo, d) => recapWindow(new Date(y, mo, d, 12).getTime()).on
  assert.ok(on(2026, 11, 26) && on(2026, 11, 31) && on(2027, 0, 1) && on(2027, 0, 15), 'open 26 Dec to 15 Jan')
  assert.ok(!on(2026, 11, 25) && !on(2027, 0, 16) && !on(2026, 10, 30), 'shut outside the window')
  // The year the recap is about: this year in December, last year in January.
  assert.equal(recapWindow(new Date(2026, 11, 28, 12).getTime()).year, 2026)
  assert.equal(recapWindow(new Date(2027, 0, 10, 12).getTime()).year, 2026)
  assert.ok(readFileSync(new URL('./yearRecap.js', import.meta.url), 'utf8').includes("'dibs.yearSeen'"), 'the seen key is dibs.yearSeen')
})
