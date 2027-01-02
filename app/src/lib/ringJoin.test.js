// Together, part 2 (v2.2.2) ring join: the waiting segment must start after the coral arc's round cap (spec section 3).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ringWaitSegment, R } from './ringJoin.js'

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`)
const cap = (stroke) => ((stroke / 2) / (2 * Math.PI * R)) * 100 * 1.15

test('no segment when segPct is at or below the cap', () => {
  assert.equal(ringWaitSegment(0.5, 0, 12), null)
  assert.equal(ringWaitSegment(0.5, cap(12), 12), null) // exactly the cap: nothing to draw
  assert.equal(ringWaitSegment(0.5, cap(12) - 0.0001, 12), null)
})

test('the segment starts after the cap and is shortened by it', () => {
  const seg = ringWaitSegment(0.4, 10, 12)
  assert.ok(seg)
  near(seg.length, 10 - cap(12))
  near(seg.offset, -(0.4 * 100 + cap(12)))
  near(seg.cap, cap(12))
})

test('the cap grows with the stroke', () => {
  assert.ok(cap(14) > cap(12))
  const a = ringWaitSegment(0, 20, 14)
  near(a.length, 20 - cap(14))
  near(a.offset, -cap(14))
})
