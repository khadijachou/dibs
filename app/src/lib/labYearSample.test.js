// The sandbox around a Lab sample build (lib/labYearSample.js) must always restore the storage it overrides, even when
// the build throws, and must never leak a sandboxed write into the real storage. Pinned to Europe/Paris like the other
// recap tests; this file only exercises the sandbox, so it needs no ledger or timezone-sensitive dates.
process.env.TZ = 'Europe/Paris'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sandbox } from './labYearSample.js'

// A minimal Storage-like object: methods on a prototype (as the browser's Storage.prototype), backed by a Map. This
// drives the sandbox's Storage.prototype branch, the one a real phone takes (getPrototypeOf !== Object.prototype).
function mockStorage() {
  const real = new Map()
  class Storage {
    getItem(k) { return real.has(k) ? real.get(k) : null }
    setItem(k, v) { real.set(k, String(v)) }
    removeItem(k) { real.delete(k) }
    clear() { real.clear() }
  }
  return { inst: new Storage(), real, proto: Storage.prototype }
}

test('a throwing build restores Storage.prototype and leaves real localStorage untouched', () => {
  const { inst, real, proto } = mockStorage()
  const prevLs = globalThis.localStorage
  globalThis.localStorage = inst
  const origGet = proto.getItem
  const origSet = proto.setItem
  try {
    localStorage.setItem('dibs.real', 'keep') // through the original methods, so it lands in `real`
    assert.throws(() => sandbox(() => {
      localStorage.setItem('dibs.sandboxed', 'x') // routed to the in-memory store, not `real`
      assert.equal(localStorage.getItem('dibs.sandboxed'), 'x')
      assert.equal(localStorage.getItem('dibs.real'), null) // the sandbox starts empty: it never sees real data
      throw new Error('boom')
    }), /boom/)

    // The prototype methods are the originals again.
    assert.equal(proto.getItem, origGet)
    assert.equal(proto.setItem, origSet)
    // Real storage kept its value and never saw the sandboxed write.
    assert.equal(real.get('dibs.real'), 'keep')
    assert.equal(real.has('dibs.sandboxed'), false)
    // Reads through the restored localStorage work normally.
    assert.equal(localStorage.getItem('dibs.real'), 'keep')
  } finally {
    globalThis.localStorage = prevLs
  }
})

test('a successful build also restores Storage.prototype and returns the build result', () => {
  const { inst, real, proto } = mockStorage()
  const prevLs = globalThis.localStorage
  globalThis.localStorage = inst
  const origGet = proto.getItem
  try {
    const out = sandbox(() => { localStorage.setItem('k', 'v'); return localStorage.getItem('k') })
    assert.equal(out, 'v')
    assert.equal(proto.getItem, origGet) // restored
    assert.equal(real.has('k'), false) // the write stayed in the sandbox
  } finally {
    globalThis.localStorage = prevLs
  }
})

test('the node path (plain-object localStorage) also restores on a throw', () => {
  // When globalThis.localStorage is a plain object (no Storage.prototype), the sandbox swaps the global and must put the
  // same object back, even on a throw.
  const store = new Map()
  const plain = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear() }
  const prevLs = globalThis.localStorage
  globalThis.localStorage = plain
  try {
    plain.setItem('dibs.real', 'keep')
    assert.throws(() => sandbox(() => { localStorage.setItem('leak', '1'); throw new Error('boom') }), /boom/)
    assert.equal(globalThis.localStorage, plain) // the same global is back
    assert.equal(store.get('dibs.real'), 'keep')
    assert.equal(store.has('leak'), false) // the sandboxed write did not reach the real store
  } finally {
    globalThis.localStorage = prevLs
  }
})
