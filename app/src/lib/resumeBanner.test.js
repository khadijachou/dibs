import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resumeBanner } from './resumeBanner.js'

// A card unlock part way through: at least one step on record, status 'unlocking'.
const goal = (over = {}) => ({ status: 'unlocking', unlockMode: 'card', unlockSteps: [{ step: 'deactivate', at: 'x' }], ...over })
const chain = (state) => ({ state })

test('waiting with a release time: done 1, the _wait sub with { time }', () => {
  const r = resumeBanner({ goal: goal(), chain: chain('waiting'), releaseTime: '21 h 40' })
  assert.deepEqual(r, { done: 1, total: 3, subKey: 'err_UNL_RESUME_sub_wait', vars: { time: '21 h 40' } })
})

test('waiting without a release time: the _wait_plain sub, no vars', () => {
  const r = resumeBanner({ goal: goal(), chain: chain('waiting'), releaseTime: null })
  assert.deepEqual(r, { done: 1, total: 3, subKey: 'err_UNL_RESUME_sub_wait_plain', vars: {} })
})

test('ready (released, retire not sent): done 1, the _ready sub', () => {
  const r = resumeBanner({ goal: goal(), chain: chain('ready') })
  assert.deepEqual(r, { done: 1, total: 3, subKey: 'err_UNL_RESUME_sub_ready', vars: {} })
})

test('remove (retired, not moved back): done 2, the _remove sub', () => {
  const r = resumeBanner({ goal: goal(), chain: chain('remove') })
  assert.deepEqual(r, { done: 2, total: 3, subKey: 'err_UNL_RESUME_sub_remove', vars: {} })
})

test('pay (back in the wallet, goal ready): done 3, the base sub', () => {
  const r = resumeBanner({ goal: goal({ status: 'ready' }), chain: chain('pay') })
  assert.deepEqual(r, { done: 3, total: 3, subKey: 'err_UNL_RESUME_sub', vars: {} })
})

test('a step sent or confirmed in this session: null', () => {
  assert.equal(resumeBanner({ goal: goal(), chain: chain('waiting'), stepThisSession: true }), null)
})

test('dismissed: null', () => {
  assert.equal(resumeBanner({ goal: goal(), chain: chain('ready'), dismissed: true }), null)
})

test('fresh unlock with no step on record: null', () => {
  assert.equal(resumeBanner({ goal: goal({ unlockSteps: [] }), chain: chain('waiting') }), null)
})

test('a withdraw unlock shows nothing', () => {
  assert.equal(resumeBanner({ goal: goal({ unlockMode: 'withdraw' }), chain: chain('ready') }), null)
})

test('chain unreadable (null) or not a resumable state: null', () => {
  assert.equal(resumeBanner({ goal: goal(), chain: null }), null)
  assert.equal(resumeBanner({ goal: goal(), chain: chain('stake') }), null)
})

test('a saving goal (not unlocking or ready): null', () => {
  assert.equal(resumeBanner({ goal: goal({ status: 'saving' }), chain: chain('waiting') }), null)
})
