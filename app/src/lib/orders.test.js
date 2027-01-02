// lib/orders.js (resume checkout, 2.2.1): the stored-order rules. A locked price is kept per goal id, restored only
// while it is still in the future, cleared on every paid / deleted / dropped path, and never carries an email or code.
// The Home row picks the soonest valid order and skips any goal that has a pay lock.
import { test } from 'node:test'
import assert from 'node:assert/strict'

// A Map-backed localStorage set before the module loads (same stand-in as soldOut.test.js).
const mem = new Map()
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  clear: () => mem.clear(),
}

const { saveOrder, storedOrder, clearOrder, soonestOrder, pruneOrders, ORDERS_KEY } = await import('./orders.js')

const NOW = Date.parse('2027-01-02T12:00:00Z')
const iso = (ms) => new Date(ms).toISOString()
const order = (id, minsLeft, extra = {}) => ({ orderId: id, orderToken: `${id}-tok`, invoice: `lnbc-${id}`, sats: 1234, usd: 5, expiresAt: iso(NOW + minsLeft * 60_000), ...extra })
const reset = () => mem.clear()

test('restore within the lock returns the same order for the same card, no shop call needed', () => {
  reset()
  saveOrder('g1', order('ord_1', 24), NOW, 'steam-5')
  const got = storedOrder('g1', NOW, 'steam-5')
  assert.ok(got, 'the order is restored')
  assert.equal(got.orderId, 'ord_1')
  assert.equal(got.orderToken, 'ord_1-tok')
  assert.equal(got.invoice, 'lnbc-ord_1')
  assert.equal(got.itemId, 'steam-5', 'the card it was saved for is kept with it')
  assert.equal(got.expiresAt, iso(NOW + 24 * 60_000), 'same expiry, so the same countdown')
})

// resume checkout (2.2.1): a stored order carries the goal's itemId, and is restored only for the goal's current card.
test('a stored record whose itemId does not match is cleared and not restored', () => {
  reset()
  saveOrder('g1', order('ord_1', 24), NOW, 'steam-5') // the order was for Steam 5
  assert.equal(storedOrder('g1', NOW, 'steam-20'), null, 'the goal now holds Steam 20: nothing is restored')
  assert.ok(!('g1' in JSON.parse(mem.get(ORDERS_KEY) || '{}')), 'and the mismatched record is dropped from storage')
})

test('a record with no itemId is cleared once the card is checked against it', () => {
  reset()
  saveOrder('g1', order('ord_1', 24), NOW) // saved before 2.2.1 stored the card, no itemId
  assert.equal(storedOrder('g1', NOW, 'steam-5'), null, 'no card on the record: it cannot be trusted, nothing restores')
  assert.ok(!('g1' in JSON.parse(mem.get(ORDERS_KEY) || '{}')), 'and it is dropped')
})

test('an email or code on the order is never stored', () => {
  reset()
  saveOrder('g1', order('ord_1', 24, { email: 'you@example.com', code: 'ABCD-1234', pin: '9999', link: 'https://x' }), NOW)
  const raw = JSON.parse(mem.get(ORDERS_KEY))['g1']
  assert.deepEqual(Object.keys(raw).sort(), ['at', 'expiresAt', 'invoice', 'orderId', 'orderToken', 'sats', 'usd'])
  assert.ok(!('email' in raw) && !('code' in raw) && !('pin' in raw) && !('link' in raw))
})

test('no restore after expiry: the entry is removed so Continue asks for a new price', () => {
  reset()
  saveOrder('g1', order('ord_1', 30), NOW)
  const later = NOW + 31 * 60_000
  assert.equal(storedOrder('g1', later), null, 'an expired lock does not restore')
  assert.ok(!('g1' in JSON.parse(mem.get(ORDERS_KEY) || '{}')), 'and is dropped from storage')
})

test('clearOrder drops a stored order (paid, confirmed, duplicate, new price)', () => {
  reset()
  saveOrder('g1', order('ord_1', 24), NOW)
  clearOrder('g1')
  assert.equal(storedOrder('g1', NOW), null)
})

test('a missing or expiry-less order is never saved', () => {
  reset()
  saveOrder('g1', null, NOW)
  saveOrder('g2', { orderId: 'x' }, NOW) // no expiresAt
  saveOrder('g3', { expiresAt: iso(NOW + 60_000) }, NOW) // no orderId
  assert.equal(mem.get(ORDERS_KEY) ?? null, null, 'nothing was written')
})

test('pruneOrders forgets a stored order whose goal is gone, keeps live ones', () => {
  reset()
  saveOrder('g1', order('ord_1', 24), NOW)
  saveOrder('g2', order('ord_2', 24), NOW)
  pruneOrders(['g1']) // g2's goal was deleted/dropped
  assert.ok(storedOrder('g1', NOW), 'the live goal keeps its order')
  assert.equal(storedOrder('g2', NOW), null, 'the gone goal loses its order')
})

// The Home row.
test('soonestOrder returns a valid order', () => {
  reset()
  saveOrder('g1', order('ord_1', 24), NOW)
  const r = soonestOrder(NOW)
  assert.equal(r?.goalId, 'g1')
  assert.equal(r?.order.orderId, 'ord_1')
})

test('soonestOrder hides an expired order', () => {
  reset()
  saveOrder('g1', order('ord_1', 30), NOW)
  assert.equal(soonestOrder(NOW + 31 * 60_000), null)
})

test('soonestOrder skips a goal that has a pay lock', () => {
  reset()
  saveOrder('g1', order('ord_1', 24), NOW)
  const hasPayLock = (id) => id === 'g1'
  assert.equal(soonestOrder(NOW, { hasPayLock }), null, 'a locked goal is owned by the unknown-outcome flow')
})

test('soonestOrder skips a record whose card no longer matches the goal', () => {
  reset()
  saveOrder('g1', order('ord_1', 24), NOW, 'steam-5')
  assert.equal(soonestOrder(NOW, { itemIdOf: () => 'steam-20' }), null, 'the goal switched card: the Home row hides it')
  assert.equal(soonestOrder(NOW, { itemIdOf: () => 'steam-5' })?.goalId, 'g1', 'a matching card still shows')
})

test('soonestOrder returns the order that expires first when two exist', () => {
  reset()
  saveOrder('g1', order('ord_1', 24), NOW)
  saveOrder('g2', order('ord_2', 10), NOW) // expires sooner
  assert.equal(soonestOrder(NOW)?.goalId, 'g2')
})

// dibs.orders must never reach stats or the log: the modules that build those read only named keys, never dibs.orders,
// and orders.js itself never imports track or log.
test('dibs.orders is never tracked or logged', async () => {
  const { readFileSync } = await import('node:fs')
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8')
  for (const f of ['./stats.js', './errors.js', './diagnostics.js']) {
    assert.ok(!read(f).includes('dibs.orders'), `${f} must not touch dibs.orders`)
    assert.ok(!read(f).includes('ORDERS_KEY'), `${f} must not touch ORDERS_KEY`)
  }
  const orders = read('./orders.js')
  assert.ok(!/\btrack\b/.test(orders) && !/from '\.\/stats\.js'/.test(orders), 'orders.js never calls track')
  assert.ok(!/\blog\(/.test(orders) && !/from '\.\/errors\.js'/.test(orders), 'orders.js never writes the log')
})
