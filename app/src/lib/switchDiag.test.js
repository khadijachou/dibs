// Copy diagnostics gains one line for the pool switch (v1.9): state, pool names, inactiveFrom, release passed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildDiagnostics } from './diagnostics.js'

const base = { version: '1.9.0', now: Date.UTC(2026, 11, 1, 12, 0), tzOffsetMin: 0, lang: 'en', demo: false, accounts: [], usedAddress: 'NQ11', staker: null, goalsShown: [], copies: [] }

test('idle shows just the state, no pool names or addresses', () => {
  const t = buildDiagnostics({ ...base, switch: { state: 'idle', from: '?', to: '?', inactiveFrom: null, releasePassed: null } })
  assert.ok(t.includes('Pool switch: idle'))
  assert.ok(!t.includes('inactiveFrom'))
})

test('moving shows pool names, inactiveFrom and release passed no', () => {
  const t = buildDiagnostics({ ...base, switch: { state: 'moving', from: 'Garuda Pool', to: 'Mint Pool', inactiveFrom: 66000000, releasePassed: false } })
  assert.ok(t.includes('Pool switch: moving · Garuda Pool to Mint Pool · inactiveFrom 66,000,000 · release passed no'))
})

test('ready shows release passed yes', () => {
  const t = buildDiagnostics({ ...base, switch: { state: 'ready', from: 'Garuda Pool', to: 'Mint Pool', inactiveFrom: 66000000, releasePassed: true } })
  assert.ok(t.includes('release passed yes'))
})

test('no switch field adds no line (older state shape unaffected)', () => {
  const t = buildDiagnostics(base)
  assert.ok(!t.includes('Pool switch'))
})
