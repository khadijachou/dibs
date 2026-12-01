// The stake checks while a pool switch is under way: no false gap, no false "unlock finished", and exactly today's
// results when no switch is on (switching defaults false). These prove the "pass the switch state in" rule.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stakeGap, stakeGapExact } from './stakeGap.js'
import { settleGoal } from './unlockFlow.js'

const L = 100_000
const g = (status, nim) => ({ status, deposits: [{ nim }] })
const GOALS = [g('saving', 3200), g('saving', 19501)] // count 22,701
const st = (active, inactive = 0, retired = 0) => ({ balance: active * L, inactiveBalance: inactive * L, retiredBalance: retired * L })

test('a switch hides the gap: the whole stake inactive reads no gap, not a 22,701 gap', () => {
  // During step 1->2 the whole stake is inactive (active 0), so inGoals - active would look like a huge gap.
  assert.equal(stakeGap({ st: st(0, 22701), goals: GOALS, switching: true }), null)
  assert.equal(stakeGapExact({ st: st(0, 22701), goals: GOALS, switching: true }), null)
})

test('switching false is exactly today: same result as omitting the flag', () => {
  assert.equal(stakeGap({ st: st(13622), goals: GOALS }), stakeGap({ st: st(13622), goals: GOALS, switching: false }))
  assert.equal(stakeGapExact({ st: st(13622), goals: GOALS }), stakeGapExact({ st: st(13622), goals: GOALS, switching: false }))
  assert.equal(stakeGap({ st: st(13622), goals: GOALS, switching: false }), 9079) // unchanged from the stakeGap test
})

test('settleGoal paused: no status moves, no false unlock finished', () => {
  // A reached saving goal whose chain read looks like a finished unlock (state pay): un-paused it would flip to ready.
  const goal = { id: 'a', status: 'saving', targetNim: 100, deposits: [{ nim: 100 }], unlockSteps: [] }
  const us = { state: 'pay' }
  const r = settleGoal('addr', goal, us, { paused: true })
  assert.equal(r.outcome, null)
  assert.equal(r.goal, goal) // the same object back, untouched
})

test('settleGoal with no us or no goal is a no-op either way', () => {
  assert.deepEqual(settleGoal('addr', null, { state: 'pay' }), { goal: null, outcome: null })
  assert.deepEqual(settleGoal('addr', null, { state: 'pay' }, { paused: true }), { goal: null, outcome: null })
})
