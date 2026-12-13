import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MOMENTS, PRIORITY, rankOf, poseOf, isOnce, hasAmount, pickHighest, depositMoments,
  enqueueMoment, takeMoment, takePathCrossings, QUEUE_KEY, PLAYED_KEY, PCT_KEY,
} from './dibMoments.js'

const store = (init = {}) => {
  const m = new Map(Object.entries(init))
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), map: m }
}

test('every moment has a pose, and the once set is exactly the five the spec names', () => {
  assert.deepEqual(Object.keys(MOMENTS).filter((m) => !MOMENTS[m].pose), [])
  const once = Object.keys(MOMENTS).filter(isOnce).sort()
  assert.deepEqual(once, ['card_ready', 'first_deposit', 'goal_reached', 'milestone_25', 'milestone_50', 'milestone_75'])
  assert.equal(poseOf('card_ready'), 'wave')
  assert.equal(poseOf('new_goal'), 'plan')
  assert.equal(poseOf('goal_reached'), 'cheer') // pose 6 is oops, so cheer uses the cheer pose
  assert.equal(hasAmount('deposit_done'), true)
  assert.equal(hasAmount('rewards_in'), true)
  assert.equal(hasAmount('milestone_50'), false)
})

test('priority: goal_reached > card_ready > milestone > first_deposit > new_week > deposit_done > the rest', () => {
  assert.equal(PRIORITY[0], 'goal_reached')
  assert.ok(rankOf('goal_reached') < rankOf('card_ready'))
  assert.ok(rankOf('card_ready') < rankOf('milestone_75'))
  assert.ok(rankOf('milestone_75') < rankOf('milestone_50'))
  assert.ok(rankOf('milestone_50') < rankOf('milestone_25'))
  assert.ok(rankOf('milestone_25') < rankOf('first_deposit'))
  assert.ok(rankOf('first_deposit') < rankOf('new_week'))
  assert.ok(rankOf('new_week') < rankOf('deposit_done'))
  assert.ok(rankOf('deposit_done') < rankOf('card_redeemed'))
  assert.ok(rankOf('card_redeemed') < rankOf('rewards_in'))
})

test('pickHighest keeps the record and wins by priority whatever the order', () => {
  assert.equal(pickHighest([]), null)
  const items = [{ m: 'deposit_done', amount: 50000 }, { m: 'goal_reached', goalId: 'g1' }, { m: 'new_week' }]
  assert.equal(pickHighest(items).m, 'goal_reached')
  assert.equal(pickHighest([{ m: 'deposit_done', amount: 7 }]).amount, 7)
  assert.equal(pickHighest([{ m: 'nope' }]), null)
})

test('depositMoments: deposit_done always, first/new-week when told, the mark crossed and 100 %', () => {
  assert.deepEqual(depositMoments({ before: 0.1, after: 0.2 }), ['deposit_done'])
  assert.deepEqual(depositMoments({ before: 0, after: 0.05, firstDeposit: true, newWeek: true }), ['deposit_done', 'first_deposit', 'new_week'])
  assert.deepEqual(depositMoments({ before: 0.4, after: 0.55 }), ['deposit_done', 'milestone_50'])
  assert.deepEqual(depositMoments({ before: 0.2, after: 0.8 }), ['deposit_done', 'milestone_25', 'milestone_50', 'milestone_75'])
  assert.deepEqual(depositMoments({ before: 0.9, after: 1 }), ['deposit_done', 'goal_reached'])
})

test('queue across screens: several queued on other screens, Home shows only the highest and clears the rest', () => {
  const s = store()
  enqueueMoment('deposit_done', { goalId: 'g1', amount: 50000 }, s)
  enqueueMoment('milestone_50', { goalId: 'g1' }, s)
  enqueueMoment('card_ready', { goalId: 'g2' }, s) // happened on another screen
  const taken = takeMoment(s)
  assert.equal(taken.m, 'card_ready')
  assert.equal(taken.pose, 'wave')
  assert.equal(takeMoment(s), null) // queue cleared: nothing lingers
})

test('deposit_done carries its amount through the queue', () => {
  const s = store()
  enqueueMoment('deposit_done', { goalId: 'g1', amount: 50000 }, s)
  assert.equal(takeMoment(s).amount, 50000)
})

test('once per goal: a milestone shown once never queues again for that goal, but a new goal can', () => {
  const s = store()
  enqueueMoment('milestone_50', { goalId: 'g1' }, s)
  assert.equal(takeMoment(s).m, 'milestone_50')
  enqueueMoment('milestone_50', { goalId: 'g1' }, s) // same goal again: dropped
  assert.equal(takeMoment(s), null)
  enqueueMoment('milestone_50', { goalId: 'g2' }, s) // a different goal: allowed
  assert.equal(takeMoment(s).m, 'milestone_50')
})

test('a reload does not replay a played moment (the queue is persisted and cleared on take)', () => {
  const s = store()
  enqueueMoment('deposit_done', { goalId: 'g1', amount: 100 }, s)
  assert.equal(takeMoment(s).m, 'deposit_done')
  // "reload": a fresh module view over the same storage sees an empty queue.
  const again = store(Object.fromEntries(s.map))
  assert.equal(takeMoment(again), null)
})

test('no duplicate (moment, goal) piles up in the queue', () => {
  const s = store()
  enqueueMoment('deposit_done', { goalId: 'g1', amount: 1 }, s)
  enqueueMoment('deposit_done', { goalId: 'g1', amount: 1 }, s)
  assert.equal(JSON.parse(s.getItem(QUEUE_KEY)).length, 1)
})

test('milestone pop: first sight records with no pop, then the crossing pops once and never after a reload', () => {
  const s = store()
  assert.deepEqual(takePathCrossings('g1', 30, s), []) // first sight: record 30, no pop
  assert.deepEqual(takePathCrossings('g1', 55, s), [50]) // crossed 50
  assert.deepEqual(takePathCrossings('g1', 55, s), []) // same percent: no replay
  assert.deepEqual(takePathCrossings('g1', 100, s), [75, 100]) // a jump pops both remaining
  const again = store(Object.fromEntries(s.map))
  assert.deepEqual(takePathCrossings('g1', 100, again), []) // reload: nothing left to pop
})

test('missing store (private mode) is quiet', () => {
  assert.doesNotThrow(() => enqueueMoment('deposit_done', { goalId: 'g1' }, null))
  assert.equal(takeMoment(null), null)
  assert.deepEqual(takePathCrossings('g1', 50, null), [])
})

test('enqueueMoment never breaks its flow when storage throws', () => {
  // A quota or private-mode store whose setItem throws must not bubble out of enqueueMoment (display only).
  const throwing = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded') } }
  assert.doesNotThrow(() => enqueueMoment('deposit_done', { goalId: 'g1', amount: 100 }, throwing))
})
