// Splash timing and mode (lib/splashTiming.js): the minimum-time exit rule and the night/holiday look decision.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MIN_SPLASH_MS, MIN_SPLASH_FULL_MS, splashMinMs, splashExitAt, splashMode, splashMinFromConnect } from './splashTiming.js'

test('the reduced-motion floor is 800 ms, the full minimum is 2000 ms, never a flash', () => {
  assert.equal(MIN_SPLASH_MS, 800)
  assert.equal(MIN_SPLASH_FULL_MS, 2000)
})

test('splashMinMs: 2 s with normal motion, the 800 ms floor with reduced motion', () => {
  assert.equal(splashMinMs(false), 2000)
  assert.equal(splashMinMs(true), 800)
})

test('splashExitAt: normal motion never exits before 2000 ms, even when ready at once', () => {
  // Shown at 1000, ready almost at once: the splash still holds to shown + 2000.
  assert.equal(splashExitAt(1000, 1200, splashMinMs(false)), 3000)
  assert.equal(splashExitAt(1000, 1000, splashMinMs(false)), 3000)
})

test('splashExitAt: reduced motion never exits before 800 ms, but leaves as soon as ready past it', () => {
  assert.equal(splashExitAt(1000, 1200, splashMinMs(true)), 1800) // ready before the floor: hold to shown + 800
  assert.equal(splashExitAt(1000, 2500, splashMinMs(true)), 2500) // ready past the floor: leave as soon as ready
})

test('splashExitAt: a slow ready exits as soon as ready, past the minimum (no extra wait)', () => {
  assert.equal(splashExitAt(1000, 5000, splashMinMs(false)), 5000)
  assert.equal(splashExitAt(1000, 5000, splashMinMs(true)), 5000)
})

test('splashMinFromConnect: a returning user with normal motion counts the 2 s from connect(); first run and reduced motion count from launch', () => {
  // Returning user, normal motion: the minimum starts when connect() resolves (seen for 2 s after the Connect popup).
  assert.equal(splashMinFromConnect({ reduced: false, onboarded: true }), true)
  // First run (onboarding): unchanged, counts from launch.
  assert.equal(splashMinFromConnect({ reduced: false, onboarded: false }), false)
  // Reduced motion: unchanged, the 800 ms floor counts from launch, whether or not onboarded.
  assert.equal(splashMinFromConnect({ reduced: true, onboarded: true }), false)
  assert.equal(splashMinFromConnect({ reduced: true, onboarded: false }), false)
})

test('splashMode: 10 Dec 22:59 is neither night nor holiday', () => {
  assert.deepEqual(splashMode(new Date(2026, 11, 10, 22, 59)), { night: false, holiday: false })
})

test('splashMode: 11 Dec 00:00 is night and holiday', () => {
  assert.deepEqual(splashMode(new Date(2026, 11, 11, 0, 0)), { night: true, holiday: true })
})

test('splashMode: 31 Dec 23:30 is night and holiday', () => {
  assert.deepEqual(splashMode(new Date(2026, 11, 31, 23, 30)), { night: true, holiday: true })
})

test('splashMode: 1 Jan 10:00 is neither', () => {
  assert.deepEqual(splashMode(new Date(2027, 0, 1, 10, 0)), { night: false, holiday: false })
})

test('splashMode: 05:00 exactly is day again, not night', () => {
  assert.equal(splashMode(new Date(2027, 0, 1, 5, 0)).night, false)
  assert.equal(splashMode(new Date(2027, 0, 1, 4, 59)).night, true)
  assert.equal(splashMode(new Date(2027, 0, 1, 23, 0)).night, true)
})
