import { test } from 'node:test'
import assert from 'node:assert/strict'
import { goalDibLine } from './goalDibLine.js'

// goalDibLine reads only goal.status, goal.deposits and plan.pace, so the tests pass hand-made plans (the same shape
// planOf returns) and never touch the chain or storage.
const D = new Date('2026-12-31')
const saving = (deposits = []) => ({ status: 'saving', deposits })
const plan = (pace) => ({ pace })

test('saving, ahead: stash + wp_nothing with the date', () => {
  assert.deepEqual(goalDibLine(saving(), plan({ kind: 'ahead', date: D })),
    { pose: 'stash', key: 'wp_nothing', vars: { date: D } })
})

test('saving, on track: stash + wp_next with amount and date', () => {
  assert.deepEqual(goalDibLine(saving(), plan({ kind: 'onTrack', amount: 500, date: D })),
    { pose: 'stash', key: 'wp_next', vars: { amount: 500, date: D } })
})

test('saving, behind: stash + wp_catch_line', () => {
  assert.deepEqual(goalDibLine(saving(), plan({ kind: 'behind', amount: 700, date: D })),
    { pose: 'stash', key: 'wp_catch_line', vars: { amount: 700, date: D } })
})

test('saving, late: stash + wp_catch_line (same sentence as behind, two weeks or more)', () => {
  assert.deepEqual(goalDibLine(saving(), plan({ kind: 'late', amount: 900, date: D })),
    { pose: 'stash', key: 'wp_catch_line', vars: { amount: 900, date: D } })
})

test('reached (100 %): cheer + wp_done, deposit count ignores non-deposit rows', () => {
  const one = saving([{ nim: 100 }])
  assert.deepEqual(goalDibLine(one, plan({ kind: 'done' })), { pose: 'cheer', key: 'wp_done_one', vars: { n: 1 } })
  const three = saving([{ nim: 100 }, { nim: 50 }, { nim: 50, kind: 'move' }, { nim: 20 }])
  assert.deepEqual(goalDibLine(three, plan({ kind: 'done' })), { pose: 'cheer', key: 'wp_done_other', vars: { n: 3 } })
})

test('unlocking, ready, redeemed, withdrawn: no Dib row (the plan card shows no sentence there)', () => {
  for (const status of ['unlocking', 'ready', 'redeemed', 'withdrawn']) {
    assert.equal(goalDibLine({ status, deposits: [] }, plan({ kind: 'done' })), null)
  }
})

test('no goal or no plan: null', () => {
  assert.equal(goalDibLine(null, plan({ kind: 'ahead', date: D })), null)
  assert.equal(goalDibLine(saving(), null), null)
})
