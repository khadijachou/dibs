import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// Map-backed localStorage stand-in, like the other lib tests.
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}

const { readObCats, writeObCats, orderByPicks } = await import('./obCats.js')

beforeEach(() => store.clear())

test('readObCats: empty when nothing saved', () => {
  assert.deepEqual(readObCats(), [])
})

test('readObCats: returns the saved array of chip ids', () => {
  localStorage.setItem('dibs.ob.cats', JSON.stringify(['games', 'travel']))
  assert.deepEqual(readObCats(), ['games', 'travel'])
})

test('readObCats: guards bad JSON and non-arrays', () => {
  localStorage.setItem('dibs.ob.cats', '{not json')
  assert.deepEqual(readObCats(), [])
  localStorage.setItem('dibs.ob.cats', JSON.stringify({ games: true }))
  assert.deepEqual(readObCats(), [])
  localStorage.setItem('dibs.ob.cats', JSON.stringify(['games', 3, null, 'food']))
  assert.deepEqual(readObCats(), ['games', 'food'])
})

test('writeObCats: saves a non-empty pick, removes the key when empty', () => {
  writeObCats(['games'])
  assert.deepEqual(readObCats(), ['games'])
  writeObCats(new Set(['food', 'travel']))
  assert.deepEqual(readObCats(), ['food', 'travel'])
  writeObCats([])
  assert.equal(localStorage.getItem('dibs.ob.cats'), null)
})

test('orderByPicks: picked chips first, each in its usual order, then the rest', () => {
  const brands = [
    { key: 'a', chip: 'games' },
    { key: 'b', chip: 'food' },
    { key: 'c', chip: 'games' },
    { key: 'd', chip: 'travel' },
    { key: 'e', chip: 'food' },
  ]
  const out = orderByPicks(brands, ['food', 'travel'])
  assert.deepEqual(out.map((b) => b.key), ['b', 'd', 'e', 'a', 'c'])
  // the input is not mutated
  assert.deepEqual(brands.map((b) => b.key), ['a', 'b', 'c', 'd', 'e'])
})

test('orderByPicks: no pick or a bad list leaves the brands untouched', () => {
  const brands = [{ key: 'a', chip: 'games' }, { key: 'b', chip: 'food' }]
  assert.equal(orderByPicks(brands, []), brands)
  assert.equal(orderByPicks(brands, null), brands)
  assert.equal(orderByPicks(brands, 'games'), brands)
})
