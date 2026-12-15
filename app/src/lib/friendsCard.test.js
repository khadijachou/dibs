import { test } from 'node:test'
import assert from 'node:assert/strict'
import { showFriendsCard, markOb2Done, ob2Done, friendsCardDone, markFriendsCardDone } from './friendsCard.js'

const base = { ob2: true, friendsOn: false, goals: [{ id: 'g1' }], done: false }

test('shows when onboarded with the 2.0 onboarding, Friends off, a goal, not done', () => {
  assert.equal(showFriendsCard(base), true)
})

test('hidden without the 2.0 onboarding flag (existing users never see it)', () => {
  assert.equal(showFriendsCard({ ...base, ob2: false }), false)
})

test('hidden when Friends is already on', () => {
  assert.equal(showFriendsCard({ ...base, friendsOn: true }), false)
})

test('hidden with no goal', () => {
  assert.equal(showFriendsCard({ ...base, goals: [] }), false)
  assert.equal(showFriendsCard({ ...base, goals: 0 }), false)
})

test('hidden once used or closed (done)', () => {
  assert.equal(showFriendsCard({ ...base, done: true }), false)
})

test('goals may be a count or an array', () => {
  assert.equal(showFriendsCard({ ...base, goals: 2 }), true)
  assert.equal(showFriendsCard({ ...base, goals: [{ id: 'a' }, { id: 'b' }] }), true)
})

test('the storage flags round-trip', () => {
  const m = new Map()
  globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }
  assert.equal(ob2Done(), false)
  assert.equal(friendsCardDone(), false)
  markOb2Done()
  markFriendsCardDone()
  assert.equal(ob2Done(), true)
  assert.equal(friendsCardDone(), true)
  assert.equal(m.get('dibs.ob2'), '1')
  assert.equal(m.get('dibs.friendsCard'), 'done')
  delete globalThis.localStorage
})
