// Popular picks (lib/popularPicks.js): one brand per category in CHIPS order, capped at four, preferring brands not in
// the promo carousel, stable for a given seed. Pure: no DOM, no storage.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { popularPicks } from './popularPicks.js'
import { CHIPS } from './brands.js'

const b = (key, chip) => ({ key, name: key, chip })
// At least one brand in every one of the seven categories (two in a couple, so "prefer non-promo" has a choice).
const FULL = [
  b('e1', 'electronics'), b('e2', 'electronics'),
  b('t1', 'tools'),
  b('g1', 'games'), b('g2', 'games'),
  b('tr1', 'travel'),
  b('s1', 'shopping'),
  b('st1', 'streaming'),
  b('f1', 'food'),
]

test('one per category in CHIPS order, capped at four, all distinct', () => {
  const picks = popularPicks(FULL, [], 1)
  assert.equal(picks.length, 4)
  assert.deepEqual(picks.map((p) => p.chip), CHIPS.slice(0, 4)) // electronics, tools, games, travel
  assert.equal(new Set(picks.map((p) => p.key)).size, 4)
})

test('every pick comes from the given brands', () => {
  const keys = new Set(FULL.map((x) => x.key))
  for (const seed of [0, 1, 2, 3, 9, 99]) for (const p of popularPicks(FULL, [], seed)) assert.ok(keys.has(p.key))
})

test('prefers a brand not in the promo slides, for any seed', () => {
  for (const seed of [0, 1, 2, 3, 4, 5, 6, 7]) {
    const picks = popularPicks(FULL, ['e1'], seed) // electronics has e1, e2; e1 is in the promo
    assert.equal(picks.find((p) => p.chip === 'electronics').key, 'e2')
  }
})

test('a category whose only brand is in the promo still contributes one', () => {
  const picks = popularPicks(FULL, ['t1'], 3) // tools has only t1
  assert.ok(picks.some((p) => p.key === 't1'))
})

test('fewer than four categories -> fewer tiles; none -> empty, hide the row', () => {
  assert.equal(popularPicks([b('g1', 'games'), b('f1', 'food')], [], 1).length, 2)
  assert.equal(popularPicks([b('g1', 'games')], [], 1).length, 1)
  assert.equal(popularPicks([], [], 1).length, 0)
})

test('stable for the same seed', () => {
  assert.deepEqual(popularPicks(FULL, [], 42).map((p) => p.key), popularPicks(FULL, [], 42).map((p) => p.key))
  assert.deepEqual(popularPicks(FULL, ['e1', 'g1'], 7).map((p) => p.key), popularPicks(FULL, ['e1', 'g1'], 7).map((p) => p.key))
})
