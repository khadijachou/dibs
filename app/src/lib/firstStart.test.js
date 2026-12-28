import { test } from 'node:test'
import assert from 'node:assert/strict'
import { firstStartNim, lowWallet, notStarted, SMALL_START } from './firstStart.js'

// firstStartNim(balance, hasStaker, weekly): a small start, never above the wallet when the wallet can open a stake.
// min = 100 for a first staker, 1 once there is a staker. base = max(min, min(1000, weekly)).
test('firstStartNim: no staker, weekly 300, across wallet sizes', () => {
  // Balance unknown: the base (the small start, capped at the week's amount).
  assert.equal(firstStartNim(null, false, 300), 300)
  // A big wallet: still the base, never more.
  assert.equal(firstStartNim(25145, false, 300), 300)
  // Between min and base: the whole wallet, floored.
  assert.equal(firstStartNim(600, false, 300), 300) // 600 >= 300 base -> base
  assert.equal(firstStartNim(150.9, false, 300), 150) // under base, over min -> floor(balance)
  // Under the first-staker min: null (low wallet, the card says how to top up).
  assert.equal(firstStartNim(40, false, 300), null)
})

test('firstStartNim: weekly 5000 is capped at the small start', () => {
  assert.equal(firstStartNim(null, false, 5000), SMALL_START)
  assert.equal(firstStartNim(25145, false, 5000), 1000)
  // A wallet between min and 1000: the floored wallet.
  assert.equal(firstStartNim(600, false, 5000), 600)
  assert.equal(firstStartNim(40, false, 5000), null)
})

test('firstStartNim: with a staker the floor is 1 NIM', () => {
  assert.equal(firstStartNim(40, true, 300), 40) // 40 >= 1 -> floor(balance)
  assert.equal(firstStartNim(0.5, true, 300), null) // under 1 NIM: empty wallet
  assert.equal(firstStartNim(600, true, 300), 300)
  assert.equal(firstStartNim(null, true, 5000), 1000)
})

test('lowWallet: a known balance under the min for the staker state', () => {
  assert.equal(lowWallet(40, false), true) // under 100, no staker
  assert.equal(lowWallet(40, true), false) // a staker only needs 1
  assert.equal(lowWallet(0.5, true), true)
  assert.equal(lowWallet(null, false), false) // unknown balance is not low
  assert.equal(lowWallet(25145, false), false)
})

test('notStarted: a saving goal with nothing saved', () => {
  assert.equal(notStarted({ status: 'saving' }, 0), true)
  assert.equal(notStarted({ status: 'saving' }, 100), false)
  assert.equal(notStarted({ status: 'unlocking' }, 0), false)
  assert.equal(notStarted({ status: 'ready' }, 0), false)
  assert.equal(notStarted(null, 0), false)
})
