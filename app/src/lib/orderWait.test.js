import { test } from 'node:test'
import assert from 'node:assert/strict'
import { orderStage, pollMs } from './orderWait.js'

const NOW = Date.parse('2026-12-11T20:00:00Z')
const ago = (ms) => NOW - ms
const MIN = 60_000

test('orderStage: under 2 min is normal (0:59)', () => {
  assert.equal(orderStage(ago(59_000), NOW), 'normal')
})

test('orderStage: 2:00 exactly is slow', () => {
  assert.equal(orderStage(ago(2 * MIN), NOW), 'slow')
})

test('orderStage: 29:59 is still slow', () => {
  assert.equal(orderStage(ago(29 * MIN + 59_000), NOW), 'slow')
})

test('orderStage: 30:00 exactly is help', () => {
  assert.equal(orderStage(ago(30 * MIN), NOW), 'help')
})

test('orderStage: 40:00 (opened late from History) is help', () => {
  assert.equal(orderStage(ago(40 * MIN), NOW), 'help')
})

test('orderStage: missing paidAt is normal', () => {
  assert.equal(orderStage(null, NOW), 'normal')
  assert.equal(orderStage(undefined, NOW), 'normal')
})

test('orderStage: ISO string input is parsed', () => {
  assert.equal(orderStage('2026-12-11T19:30:00Z', NOW), 'help') // 30 min earlier
  assert.equal(orderStage('2026-12-11T19:59:30Z', NOW), 'normal') // 30 s earlier
})

test('pollMs: 5 s before 2 min, 30 s after', () => {
  assert.equal(pollMs(ago(59_000), NOW), 5000)
  assert.equal(pollMs(ago(2 * MIN), NOW), 30_000)
  assert.equal(pollMs(ago(40 * MIN), NOW), 30_000)
})

test('pollMs: missing paidAt polls at 5 s', () => {
  assert.equal(pollMs(null, NOW), 5000)
})

test('pollMs: ISO string input is parsed', () => {
  assert.equal(pollMs('2026-12-11T19:57:00Z', NOW), 30_000) // 3 min earlier
})
