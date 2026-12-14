// The splash card brands (lib/splashBrands.js): read with the fixed fallback, save only a full set of four, read back.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { BRANDS } from './brands.js'
import { splashBrandKeys, splashBrands } from './splashBrands.js'

function fakeStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}

beforeEach(() => { globalThis.localStorage = fakeStorage() })

test('nothing saved: the fixed four brands, all real', () => {
  assert.deepEqual(splashBrandKeys(), ['steam', 'amazon', 'apple', 'xbox'])
  for (const b of splashBrands()) assert.ok(b && BRANDS.some((x) => x.key === b.key))
})

test('a saved list is read back, padded to four and de-duplicated', () => {
  localStorage.setItem('dibs.splashBrands', JSON.stringify(['netflix', 'uber']))
  const keys = splashBrandKeys()
  assert.equal(keys.length, 4)
  assert.deepEqual(keys.slice(0, 2), ['netflix', 'uber'])
  assert.equal(new Set(keys).size, 4)
})

test('unknown keys in the saved list are skipped', () => {
  localStorage.setItem('dibs.splashBrands', JSON.stringify(['not-a-brand', 'steam']))
  assert.ok(!splashBrandKeys().includes('not-a-brand'))
  assert.ok(splashBrandKeys().includes('steam'))
})

test('a broken saved value falls back to the four', () => {
  localStorage.setItem('dibs.splashBrands', '{not json')
  assert.deepEqual(splashBrandKeys(), ['steam', 'amazon', 'apple', 'xbox'])
})
