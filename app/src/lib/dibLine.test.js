// Dib's Home line (Dibs 2.0 part 4b): the right key and percent for each goal state.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dibLine } from './dibLine.js'

const goal = (over = {}) => ({ status: 'saving', targetNim: 1000, deposits: [], ...over })
const dep = (nim) => ({ nim, at: '2026-01-01T00:00:00Z' })

test('no goal -> null', () => {
  assert.equal(dibLine(null, 'Sam'), null)
})

test('nothing saved -> start line (name is ignored)', () => {
  assert.deepEqual(dibLine(goal({ deposits: [] }), 'Sam'), { key: 'home_dib_start' })
  assert.deepEqual(dibLine(goal({ deposits: [dep(0)] }), null), { key: 'home_dib_start' })
})

test('part way with a name -> pct line with the rounded percent', () => {
  assert.deepEqual(dibLine(goal({ deposits: [dep(500)] }), 'Sam'), { key: 'home_dib_pct', pct: 50 })
})

test('part way without a name -> noname pct line', () => {
  assert.deepEqual(dibLine(goal({ deposits: [dep(680)] }), ''), { key: 'home_dib_pct_noname', pct: 68 })
  assert.deepEqual(dibLine(goal({ deposits: [dep(680)] }), null), { key: 'home_dib_pct_noname', pct: 68 })
})

test('reached 100 % but still saving -> ready line (no pct)', () => {
  assert.deepEqual(dibLine(goal({ deposits: [dep(1000)] }), 'Sam'), { key: 'home_dib_ready' })
  assert.deepEqual(dibLine(goal({ deposits: [dep(1200)] }), null), { key: 'home_dib_ready' })
})

test('unlocking -> ready line', () => {
  assert.deepEqual(dibLine(goal({ status: 'unlocking', deposits: [dep(1000)] }), 'Sam'), { key: 'home_dib_ready' })
})

test('ready to buy -> ready line', () => {
  assert.deepEqual(dibLine(goal({ status: 'ready', deposits: [dep(1000)] }), 'Sam'), { key: 'home_dib_ready' })
})

test('percent never exceeds 100 and is a whole number', () => {
  const r = dibLine(goal({ deposits: [dep(333)] }), 'Sam')
  assert.equal(r.pct, 33)
  assert.equal(Number.isInteger(r.pct), true)
})
