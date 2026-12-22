// real-shares: share XP and the Spread the word badge are recorded only when a share really completed (navigator.share
// resolved without AbortError, result 'shared'). The honor confirmation is gone. Cancel, failure or the copy + X page
// fallback records nothing. Existing sharedIds and the spread flag are never touched by the change.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}

const { shareEarns, setShared, isShared, evaluate } = await import('./badges.js')
const { addSharedId, getSharedIds, xpEvents, XP } = await import('./xp.js')

beforeEach(() => store.clear())

// Exactly what App.jsx recordShare does for a finished share: Spread the word on any completed share, +30 XP only when
// the share earns XP (a badge or a month), nothing on a cancel, a failure or the no-signal fallback.
const recordShare = (result, { id, xp }) => { if (shareEarns(result)) { setShared(); if (xp) addSharedId(id) } }
const shareXp = () => xpEvents({ sharedIds: getSharedIds() }).filter((e) => e.kind === 'share').reduce((s, e) => s + e.xp, 0)

test('shareEarns is true only for a completed share', () => {
  assert.equal(shareEarns('shared'), true)
  assert.equal(shareEarns('fallback'), false) // copy + save + X page: no completion signal
  assert.equal(shareEarns('cancelled'), false) // AbortError
  assert.equal(shareEarns('failed'), false)
  assert.equal(shareEarns(undefined), false)
})

test('a completed badge share records the +30 XP and Spread the word once', () => {
  recordShare('shared', { id: 'first', xp: true })
  assert.equal(getSharedIds().length, 1)
  assert.equal(getSharedIds()[0].id, 'first')
  assert.equal(isShared(), true)
  assert.equal(shareXp(), XP.share) // 30
  // Sharing the same badge again adds no XP and no extra entry.
  recordShare('shared', { id: 'first', xp: true })
  assert.equal(getSharedIds().length, 1)
  assert.equal(shareXp(), XP.share)
  // A different badge is its own +30.
  recordShare('shared', { id: 'planted', xp: true })
  assert.equal(getSharedIds().length, 2)
  assert.equal(shareXp(), 2 * XP.share)
})

test('a cancelled share (AbortError) records nothing', () => {
  recordShare('cancelled', { id: 'first', xp: true })
  assert.equal(getSharedIds().length, 0)
  assert.equal(isShared(), false)
  assert.equal(shareXp(), 0)
})

test('the copy / X-page fallback records nothing and no XP', () => {
  recordShare('fallback', { id: 'first', xp: true })
  assert.equal(getSharedIds().length, 0)
  assert.equal(isShared(), false)
  assert.equal(shareXp(), 0)
})

test('a failed share records nothing', () => {
  recordShare('failed', { id: 'first', xp: true })
  assert.equal(getSharedIds().length, 0)
  assert.equal(isShared(), false)
})

test('Spread the word is earned only on a completed share', () => {
  const spread = () => evaluate({ shared: isShared() }).some((b) => b.id === 'spread')
  assert.equal(spread(), false)
  recordShare('fallback', { id: 'first', xp: true })
  assert.equal(spread(), false)
  recordShare('cancelled', { id: 'first', xp: true })
  assert.equal(spread(), false)
  recordShare('shared', { id: 'first', xp: true })
  assert.equal(spread(), true)
})

test('a completed rewards share counts toward Spread the word but grants no XP of its own', () => {
  recordShare('shared', { id: 'rewards', xp: false })
  assert.equal(isShared(), true)
  assert.equal(getSharedIds().length, 0) // no sharedId, so no +30
  assert.equal(shareXp(), 0)
})

test('existing sharedIds and the spread flag survive the change (no migration wipes them)', () => {
  // A phone that earned share XP and the badge before this build.
  store.set('dibs.badges.sharedIds', JSON.stringify([{ id: 'first', at: '2026-11-01T00:00:00.000Z' }, { id: 'month:2026-11', at: '2026-11-02T00:00:00.000Z' }]))
  store.set('dibs.badges.shared', '1')
  // The new code reads them untouched.
  assert.equal(getSharedIds().length, 2)
  assert.equal(isShared(), true)
  assert.equal(shareXp(), 2 * XP.share) // both still pay
  assert.equal(evaluate({ shared: isShared() }).some((b) => b.id === 'spread'), true)
  // A fresh cancelled share does not remove any of it.
  recordShare('cancelled', { id: 'planted', xp: true })
  assert.equal(getSharedIds().length, 2)
  assert.equal(isShared(), true)
})
