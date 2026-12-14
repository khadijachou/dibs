// Splash timing and mode (lib/splashTiming.js): the minimum-time exit rule and the night/holiday look decision.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MIN_SPLASH_MS, splashExitAt, splashMode } from './splashTiming.js'

test('the minimum is 800 ms, never a flash', () => {
  assert.equal(MIN_SPLASH_MS, 800)
})

test('splashExitAt: ready before the minimum waits for the minimum', () => {
  // Shown at 1000, ready almost at once: the splash still holds to shown + 800.
  assert.equal(splashExitAt(1000, 1200), 1800)
  assert.equal(splashExitAt(1000, 1000), 1800)
})

test('splashExitAt: a slow ready exits as soon as ready, past the minimum', () => {
  assert.equal(splashExitAt(1000, 5000), 5000)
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
