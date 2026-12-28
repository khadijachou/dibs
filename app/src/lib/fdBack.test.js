import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}
const { fdBackDue, takeFdBack, pruneFdBack, _resetFdBack, ONE_DAY, SEVEN_DAYS } = await import('./fdBack.js')
const { _resetLastVisit } = await import('./lastVisit.js')

const NOW = new Date(2026, 11, 20, 12).getTime()
const zero = { id: 'g1', status: 'saving', targetNim: 1000, deposits: [] }

beforeEach(() => { store.clear(); _resetFdBack(); _resetLastVisit() })

test('fdBackDue: needs a last visit 1+ day ago, a 0-NIM goal, and no show in the last 7 days', () => {
  const base = { now: NOW, goalNotStarted: true, lastShownForGoal: null }
  assert.equal(fdBackDue({ ...base, lastVisit: NOW - ONE_DAY }), true)
  assert.equal(fdBackDue({ ...base, lastVisit: NOW - ONE_DAY + 1 }), false, 'under 1 day: no')
  assert.equal(fdBackDue({ ...base, lastVisit: null }), false, 'no last visit: no')
  assert.equal(fdBackDue({ ...base, lastVisit: NOW - 2 * ONE_DAY, goalNotStarted: false }), false, 'goal started: no')
  assert.equal(fdBackDue({ ...base, lastVisit: NOW - 2 * ONE_DAY, lastShownForGoal: NOW - SEVEN_DAYS + 1 }), false, 'shown within 7 days: no')
  assert.equal(fdBackDue({ ...base, lastVisit: NOW - 2 * ONE_DAY, lastShownForGoal: NOW - SEVEN_DAYS }), true, 'shown 7 days ago: yes')
})

test('takeFdBack: shows once per session, records the show, not again for 7 days', () => {
  // A last visit 2 days ago (lastEarned.at).
  recordEarnedAt(NOW - 2 * ONE_DAY)
  assert.equal(takeFdBack(zero, NOW), true)
  // The show is recorded under the goal id.
  assert.deepEqual(Object.keys(JSON.parse(store.get('dibs.fd.back'))), ['g1'])
  // Session latch: not again this session, even for a fresh mount.
  assert.equal(takeFdBack(zero, NOW), false)
  // A new session, within 7 days of the recorded show: still no.
  _resetFdBack()
  assert.equal(takeFdBack(zero, NOW + 3 * ONE_DAY), false)
  // A new session, 7 days after the show: due again.
  _resetFdBack()
  assert.equal(takeFdBack(zero, NOW + SEVEN_DAYS), true)
})

test('takeFdBack: not before 1 day, not for a started goal, not without a last visit', () => {
  recordEarnedAt(NOW - 2 * ONE_DAY)
  assert.equal(takeFdBack({ ...zero, deposits: [{ nim: 100 }] }, NOW), false, 'started goal')
  _resetFdBack()
  // Last visit only a few hours ago.
  store.clear(); _resetLastVisit()
  recordEarnedAt(NOW - 3 * 60 * 60 * 1000)
  assert.equal(takeFdBack(zero, NOW), false, 'under 1 day')
  _resetFdBack()
  // No last visit at all.
  store.clear(); _resetLastVisit()
  assert.equal(takeFdBack(zero, NOW), false, 'no last visit')
})

test('pruneFdBack: drops entries for goals that no longer exist', () => {
  store.set('dibs.fd.back', JSON.stringify({ g1: NOW, g2: NOW, g3: NOW }))
  pruneFdBack(['g1', 'g3'])
  assert.deepEqual(JSON.parse(store.get('dibs.fd.back')), { g1: NOW, g3: NOW })
})

// recordEarned stamps lastEarned.at with Date.now(); for a controlled last-visit time we write the store directly in
// the same shape lastVisit.js reads.
function recordEarnedAt(at) {
  store.set('dibs.lastEarned', JSON.stringify({ value: 1, at }))
  _resetLastVisit()
}
