// Faster startup (2.1.3): Home is fresh on chain data alone, never on a Render server; and the fiat rate falls back to
// the last saved rate so it never keeps Home faded. These are the pure rules behind App.jsx start() and useFiat.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chainReady } from './freshStart.js'
import { chooseFiat } from './fiatValue.js'

test('Add NIM stays disabled until chain data is in: no balance, not ready', () => {
  assert.equal(chainReady({ address: 'NQ11 ABCD', balance: null }), false)
  assert.equal(chainReady({ address: 'NQ11 ABCD', balance: undefined }), false)
  assert.equal(chainReady({ address: null, balance: 1000 }), false)
  assert.equal(chainReady({ address: 'NQ11 ABCD', balance: NaN }), false)
})

test('Home turns fresh on address + balance, even a zero balance', () => {
  assert.equal(chainReady({ address: 'NQ11 ABCD', balance: 25145 }), true)
  assert.equal(chainReady({ address: 'NQ11 ABCD', balance: 0 }), true)
})

test('Home turns fresh without any Render server answering: the catalogue/server state is not in the gate', () => {
  // chainReady takes only chain inputs; no catalogue, friends, stats or orders flag can keep it false. A sleeping
  // server (catalogDown) cannot hold Home faded once the chain data is in.
  const chain = { address: 'NQ11 ABCD', balance: 9000 }
  assert.equal(chainReady({ ...chain, catalogDown: true, friendsDown: true, serverAsleep: true }), true)
})

test('fiat rate fallback after 2 s: no live rate falls back to the last saved rate, marked stale', () => {
  const last = { code: 'USD', rate: 0.00022 }
  // Live missing (prices failed or still inflight past the 2 s race) and Home no longer refreshing: use the last rate.
  const r = chooseFiat({ live: null, snap: null, refreshing: false, last })
  assert.deepEqual(r, { code: 'USD', rate: 0.00022, stale: true })
})

test('fiat rate: a live rate always wins over the snapshot and the last saved rate', () => {
  const live = { code: 'EUR', rate: 0.0002 }
  const r = chooseFiat({ live, snap: { code: 'USD', rate: 0.0003 }, refreshing: true, last: { code: 'USD', rate: 0.0001 } })
  assert.deepEqual(r, live)
})

test('fiat rate: while still refreshing, the snapshot rate shows before the last saved rate', () => {
  const r = chooseFiat({ live: null, snap: { code: 'USD', rate: 0.0003 }, refreshing: true, last: { code: 'USD', rate: 0.0001 } })
  assert.deepEqual(r, { code: 'USD', rate: 0.0003 })
})

test('fiat rate: nothing to show when there is no live, snapshot or last saved rate', () => {
  assert.equal(chooseFiat({ live: null, snap: null, refreshing: false, last: null }), null)
})
