// Chunky component logic (Dibs 2.0 part 4a): milestone node states and the Chip selected class.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { milestoneNodes, chipClass, MILESTONES } from './chunky.js'

const states = (percent) => milestoneNodes(percent).map((n) => n.state)

test('default milestones are the app quarters, gift at 100', () => {
  assert.deepEqual(MILESTONES, [25, 50, 75, 100])
})

test('milestoneNodes: 0 percent -> first is next, 100 stays last', () => {
  assert.deepEqual(states(0), ['next', 'later', 'later', 'last'])
})

test('milestoneNodes: 25 percent -> first passed, second next', () => {
  assert.deepEqual(states(25), ['passed', 'next', 'later', 'last'])
})

test('milestoneNodes: 50 percent -> two passed, 75 next', () => {
  assert.deepEqual(states(50), ['passed', 'passed', 'next', 'last'])
})

test('milestoneNodes: 68 percent -> 25 and 50 passed, 75 next, 100 last', () => {
  assert.deepEqual(states(68), ['passed', 'passed', 'next', 'last'])
})

test('milestoneNodes: 100 percent -> all marks passed, 100 is last (gift)', () => {
  assert.deepEqual(states(100), ['passed', 'passed', 'passed', 'last'])
})

test('milestoneNodes: the 100 node is never "passed" or "next", always last', () => {
  for (const p of [0, 25, 50, 68, 100, 140]) {
    const last = milestoneNodes(p).at(-1)
    assert.equal(last.threshold, 100)
    assert.equal(last.state, 'last')
  }
})

test('milestoneNodes: carries each threshold through, and custom thresholds work', () => {
  assert.deepEqual(milestoneNodes(60, [20, 40, 60, 80, 100]).map((n) => [n.threshold, n.state]),
    [[20, 'passed'], [40, 'passed'], [60, 'passed'], [80, 'next'], [100, 'last']])
})

test('milestoneNodes: a non-finite percent is treated as 0', () => {
  assert.deepEqual(states(NaN), ['next', 'later', 'later', 'last'])
  assert.deepEqual(states(undefined), ['next', 'later', 'later', 'last'])
})

test('chipClass: selected adds "on", otherwise just the base class', () => {
  assert.equal(chipClass(true), 'chunk-chip on')
  assert.equal(chipClass(false), 'chunk-chip')
  assert.equal(chipClass(undefined), 'chunk-chip')
})
