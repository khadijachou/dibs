// Welcome back decision (lib/welcomeBack.js): 2 days -> no; 3 days -> yes; already shown -> no; no last visit -> no.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { welcomeBack, THREE_DAYS } from './welcomeBack.js'

const NOW = new Date(2026, 11, 14, 12, 0).getTime()
const daysAgo = (n) => NOW - n * 24 * 60 * 60 * 1000

test('2 days ago: no', () => {
  assert.equal(welcomeBack({ lastVisit: daysAgo(2), now: NOW, shownThisSession: false }), false)
})

test('3 days ago: yes', () => {
  assert.equal(welcomeBack({ lastVisit: daysAgo(3), now: NOW, shownThisSession: false }), true)
})

test('exactly 3 days (to the ms): yes', () => {
  assert.equal(welcomeBack({ lastVisit: NOW - THREE_DAYS, now: NOW, shownThisSession: false }), true)
})

test('already shown this session: no', () => {
  assert.equal(welcomeBack({ lastVisit: daysAgo(5), now: NOW, shownThisSession: true }), false)
})

test('no last visit: no', () => {
  assert.equal(welcomeBack({ lastVisit: null, now: NOW, shownThisSession: false }), false)
  assert.equal(welcomeBack({ lastVisit: NaN, now: NOW, shownThisSession: false }), false)
})
