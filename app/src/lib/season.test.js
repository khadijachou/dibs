import { test } from 'node:test'
import assert from 'node:assert/strict'
import { holidaySlideOn } from './season.js'

// Local midnight of a given day this test uses as the device's local time (new Date(y, m, d) is local midnight).
const at = (y, m, d, h = 0, min = 0) => new Date(y, m, d, h, min).getTime()

test('off before the window: 10 December is false, even at the last local minute', () => {
  assert.equal(holidaySlideOn(at(2026, 11, 10)), false)
  assert.equal(holidaySlideOn(at(2026, 11, 10, 23, 59)), false)
})

test('on from the first local minute of 11 December', () => {
  assert.equal(holidaySlideOn(at(2026, 11, 11)), true)
  assert.equal(holidaySlideOn(at(2026, 11, 11, 0, 0)), true)
})

test('on through the last local minute of 24 December', () => {
  assert.equal(holidaySlideOn(at(2026, 11, 24)), true)
  assert.equal(holidaySlideOn(at(2026, 11, 24, 23, 59)), true)
})

test('off from the first local minute of 25 December', () => {
  assert.equal(holidaySlideOn(at(2026, 11, 25)), false)
  assert.equal(holidaySlideOn(at(2026, 11, 25, 0, 0)), false)
})

test('off outside December entirely', () => {
  assert.equal(holidaySlideOn(at(2026, 10, 24)), false) // 24 November
  assert.equal(holidaySlideOn(at(2027, 0, 11)), false) // 11 January
  assert.equal(holidaySlideOn(at(2026, 5, 15)), false) // 15 June
})
