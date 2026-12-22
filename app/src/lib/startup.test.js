// Startup timings (lib/startup.js): marks persist, first wins, last 3 launches kept. Numbers only.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startupMark, startupLaunches, _resetStartup } from './startup.js'

function fakeStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}
beforeEach(() => { globalThis.localStorage = fakeStorage(); _resetStartup() })

test('marks are recorded and read back, numbers only', () => {
  startupMark('splashShown', 5)
  startupMark('connect', 1200)
  startupMark('homeFresh', 2100)
  const launches = startupLaunches()
  assert.equal(launches.length, 1)
  assert.deepEqual(launches[0], { splashShown: 5, connect: 1200, homeFresh: 2100 })
})

test('first value wins: a later balance read never overwrites the launch figure', () => {
  startupMark('balance', 2000)
  startupMark('balance', 9000)
  assert.equal(startupLaunches()[0].balance, 2000)
})

test('an unknown field is ignored', () => {
  startupMark('secret', 1)
  assert.equal(startupLaunches().length, 0)
})

test('only the last 3 launches are kept', () => {
  // Seed three past launches directly, then start a fourth; the oldest drops.
  localStorage.setItem('dibs.startup', JSON.stringify([{ homeFresh: 1 }, { homeFresh: 2 }, { homeFresh: 3 }]))
  startupMark('homeFresh', 4)
  const l = startupLaunches()
  assert.equal(l.length, 3)
  assert.deepEqual(l.map((x) => x.homeFresh), [2, 3, 4])
})
