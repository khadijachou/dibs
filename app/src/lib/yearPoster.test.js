// The year share image holds only numbers, logos and the wordmark: no address, no code, no name (not even a friend's).
// The image is drawn from yearPosterStats + yearCardTiles, so this checks those inputs carry nothing personal, built from
// a real full-year recap whose Steam card was sent as a gift to "Sami" (so a name IS in the recap, and must be dropped).
process.env.TZ = 'Europe/Paris'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { labYearSamples } from './labYearSample.js'
import { yearRecap } from './yearRecap.js'
import { yearPosterStats, yearCardTiles } from './yearPoster.js'

const NOW = new Date(2026, 11, 28, 12).getTime() // 28 Dec 2026, inside the window
const fullYear = () => labYearSamples(NOW).find((s) => s.id === 'full-year').inputs

test('the recap itself carries the friend name and the card payments (so the drop below is real)', () => {
  const recap = yearRecap(fullYear())
  assert.deepEqual(recap.giftsSent, [{ name: 'Sami' }])
  assert.ok(recap.cards.length >= 2)
  assert.ok(recap.cards.some((c) => typeof c.at === 'string')) // payment dates are on the recap cards
})

test('the poster inputs carry no address, code, payment reference or friend name', () => {
  const recap = yearRecap(fullYear())
  const stats = yearPosterStats(recap)
  const tiles = yearCardTiles(recap)
  const blob = JSON.stringify({ stats, tiles })

  assert.ok(!blob.includes('Sami'), 'no friend name')
  assert.ok(!/NQ[0-9A-Z]/i.test(blob), 'no Nimiq address')
  assert.ok(!/labhash/i.test(blob) && !/LAB-\d/.test(blob), 'no payment hash or order id')
  // The stats are only numbers (and the year), nothing else.
  assert.deepEqual(Object.keys(stats).sort(), ['cardCount', 'pool', 'runWeeks', 'saved', 'year'])
  for (const [k, v] of Object.entries(stats)) assert.ok(v === null || typeof v === 'number', `${k} is a number or null`)
  // The tiles are colours, a logo path and a one-letter fallback: no name, no value, no date.
  for (const tdata of tiles) {
    assert.deepEqual(Object.keys(tdata).sort(), ['from', 'letter', 'logo', 'to'])
    assert.ok(tdata.letter.length === 1, 'the fallback is a single letter, not a name')
  }
})

test('a thin year poster carries no personal data either', () => {
  const inputs = labYearSamples(NOW).find((s) => s.id === 'thin-year').inputs
  const recap = yearRecap(inputs)
  const blob = JSON.stringify({ stats: yearPosterStats(recap), tiles: yearCardTiles(recap) })
  assert.ok(!/NQ[0-9A-Z]/i.test(blob) && !blob.includes('Sami'))
  assert.equal(yearPosterStats(recap).pool, null) // nothing earned
})
