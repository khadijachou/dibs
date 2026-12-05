import { test } from 'node:test'
import assert from 'node:assert/strict'
import { threshold, shouldShow, launchSequence, GROW_BADGES } from './rewardMoment.js'
import { launchGrowth } from './earnLog.js'

// A launch where the popup should show: a returning user, on Home, reliable, grown past the bar, first time today.
const base = {
  growth: 21, inGoals: 20000, reliable: true, firstVisit: false,
  today: '2026-12-05', lastDay: '2026-12-04', off: false, onHome: true, lab: false, pending: false, figureLate: false,
}

test('threshold scales inGoals x 0.0002, floored at 0.1, capped at 1', () => {
  assert.equal(threshold(300), 0.1) // 0.06 -> floor 0.1
  assert.equal(threshold(500), 0.1) // exactly the floor
  assert.equal(threshold(2500), 0.5)
  assert.equal(threshold(5000), 1) // exactly the cap
  assert.equal(threshold(50000), 1) // way over: still capped
  assert.equal(threshold(0), 0.1) // floor even at zero (inGoals > 0 is a separate gate)
  assert.equal(threshold(null), 0.1)
})

// --- Test plan 1: the happy path and each gate, one at a time ---
test('plan 1: shows on a grown, reliable, same-pool launch, first time today', () => {
  assert.equal(shouldShow(base), true)
})

test('plan 1: a first visit (no previous figure) never shows', () => {
  assert.equal(shouldShow({ ...base, firstVisit: true }), false)
})

test('plan 1: an unreliable launch (gap, pool switch, settling, first state) never shows', () => {
  assert.equal(shouldShow({ ...base, reliable: false }), false)
})

test('plan 1: inGoals 0 never shows (nothing staked toward goals)', () => {
  assert.equal(shouldShow({ ...base, inGoals: 0 }), false)
})

test('plan 1: growth below the pool-sized threshold never shows', () => {
  assert.equal(shouldShow({ ...base, inGoals: 20000, growth: 0.9 }), false) // bar is 1
  assert.equal(shouldShow({ ...base, inGoals: 20000, growth: 1 }), true) // exactly the bar
  assert.equal(shouldShow({ ...base, inGoals: 300, growth: 0.09 }), false) // bar is 0.1
  assert.equal(shouldShow({ ...base, inGoals: 300, growth: 0.1 }), true)
})

test('plan 1: the switch off never shows', () => {
  assert.equal(shouldShow({ ...base, off: true }), false)
})

test('plan 1: off Home, in the Lab, or with a Nimiq Pay request pending never shows', () => {
  assert.equal(shouldShow({ ...base, onHome: false }), false)
  assert.equal(shouldShow({ ...base, lab: true }), false)
  assert.equal(shouldShow({ ...base, pending: true }), false)
})

test('plan 1: a figure that arrived after the 1.2 s wait never shows (Welcome back instead)', () => {
  assert.equal(shouldShow({ ...base, figureLate: true }), false)
})

// --- Test plan 2: the once-a-day rule and midnight (local date) ---
test('plan 2: a second launch the same day never shows', () => {
  assert.equal(shouldShow({ ...base, lastDay: '2026-12-05' }), false) // already shown today
})

test('plan 2: midnight (local): a new local date shows again', () => {
  assert.equal(shouldShow({ ...base, today: '2026-12-06', lastDay: '2026-12-05' }), true)
})

test('plan 2: never shown before (lastDay null) shows', () => {
  assert.equal(shouldShow({ ...base, lastDay: null }), true)
})

// --- Test plan 5: real data shapes through launchGrowth (the amount the popup would show) ---
test('plan 5: a null previous figure gives 0 growth -> never shows', () => {
  const growth = launchGrowth(309, null) // earnedAtLaunch null = a first visit
  assert.equal(growth, 0)
  assert.equal(shouldShow({ ...base, growth, firstVisit: true }), false)
})

test('plan 5: a drop gives 0 growth -> never shows', () => {
  const growth = launchGrowth(900, 1500) // the total fell (unstaking), never negative
  assert.equal(growth, 0)
  assert.equal(shouldShow({ ...base, growth }), false)
})

test('plan 5: earned null gives 0 growth -> never shows', () => {
  const growth = launchGrowth(null, 1500)
  assert.equal(growth, 0)
  assert.equal(shouldShow({ ...base, growth }), false)
})

test('plan 5: inGoals 0 with a real rise still never shows', () => {
  const growth = launchGrowth(321, 300) // +21, a real rise
  assert.equal(growth, 21)
  assert.equal(shouldShow({ ...base, growth, inGoals: 0 }), false)
})

test('plan 5: a real rise above the bar shows, and the figure is the Home-line growth', () => {
  const growth = launchGrowth(2421, 2400) // +21, the same figure the Home line shows
  assert.equal(growth, 21)
  assert.equal(shouldShow({ ...base, growth }), true)
})

// --- The grow-badge group folded into the popup ---
test('GROW_BADGES is the staking group, in order', () => {
  assert.deepEqual(GROW_BADGES, ['sprout', 'orchard', 'forest', 'canopy'])
})

// --- The launch order (pure) ---
test('order: popup only', () => {
  const r = launchSequence({ popup: true })
  assert.deepEqual(r.order, ['splash', 'popup'])
  assert.equal(r.markDay, true)
})

test('order: popup and What’s new (What’s new first, then the popup)', () => {
  const r = launchSequence({ popup: true, whatsNew: true })
  assert.deepEqual(r.order, ['splash', 'whatsNew', 'popup'])
  assert.equal(r.markDay, true)
})

test('order: What’s new with Show me (popup dropped, day NOT marked)', () => {
  const r = launchSequence({ popup: true, whatsNew: true, showMeAway: true })
  assert.deepEqual(r.order, ['splash', 'whatsNew'])
  assert.equal(r.markDay, false) // the day is not marked when the popup never appears
})

test('order: Welcome back only (no popup: below threshold, second launch, switch off, slow figure)', () => {
  const r = launchSequence({ welcome: true, popup: false })
  assert.deepEqual(r.order, ['splash', 'welcomeBack'])
  assert.equal(r.markDay, false)
})

test('order: popup plus a gift reveal (reveal after the popup)', () => {
  const r = launchSequence({ popup: true, giftReveal: true })
  assert.deepEqual(r.order, ['splash', 'popup', 'giftReveal'])
})

test('order: popup plus a badge band (band after the popup)', () => {
  const r = launchSequence({ popup: true, badgeBand: true })
  assert.deepEqual(r.order, ['splash', 'popup', 'badgeBand'])
})

test('order: popup plus a rank sheet (sheet after the popup)', () => {
  const r = launchSequence({ popup: true, rankSheet: true })
  assert.deepEqual(r.order, ['splash', 'popup', 'rankSheet'])
})

test('order: everything at once on a popup launch, What’s new leads and the rest trail', () => {
  const r = launchSequence({ popup: true, whatsNew: true, giftReveal: true, badgeBand: true, rankSheet: true })
  assert.deepEqual(r.order, ['splash', 'whatsNew', 'popup', 'giftReveal', 'badgeBand', 'rankSheet'])
  assert.equal(r.markDay, true)
})

test('order: a welcome launch keeps the v1.10.2 order (welcome, gift, What’s new, rank)', () => {
  const r = launchSequence({ welcome: true, giftReveal: true, whatsNew: true, rankSheet: true })
  assert.deepEqual(r.order, ['splash', 'welcomeBack', 'giftReveal', 'whatsNew', 'rankSheet'])
  assert.equal(r.markDay, false)
})
