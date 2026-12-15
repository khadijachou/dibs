// logoArt.js must hold the traced v3 paths byte for byte: every d string has to appear verbatim in
// the SVG file it came from. If this fails, someone edited the art by hand instead of re-running
// tools/svg-to-js.mjs. Mascot comes from mascot.svg, the wordmark from wordmark-on-light.svg.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { MASCOT, MASCOT_HAT, WORDMARK } from '../components/logoArt.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const PUB = join(HERE, '..', '..', 'public', 'dibs-logo-v3')
const mascotSvg = readFileSync(join(PUB, 'mascot.svg'), 'utf8')
const hatSvg = readFileSync(join(PUB, 'mascot-hat.svg'), 'utf8')
const wordmarkSvg = readFileSync(join(PUB, 'wordmark-on-light.svg'), 'utf8')

test('every mascot d string appears verbatim in mascot.svg', () => {
  assert.equal(MASCOT.groups.length, 5)
  for (const g of MASCOT.groups) {
    assert.ok(g.d && g.d.length > 0, 'd is non-empty')
    assert.ok(mascotSvg.includes(g.d), 'd copied byte for byte from mascot.svg')
  }
})

test('every holiday mascot d string appears verbatim in mascot-hat.svg', () => {
  assert.equal(MASCOT_HAT.groups.length, 5)
  assert.equal(MASCOT_HAT.viewBox, '113 174 1016 899')
  for (const g of MASCOT_HAT.groups) {
    assert.ok(g.d && g.d.length > 0, 'd is non-empty')
    assert.ok(hatSvg.includes(g.d), 'd copied byte for byte from mascot-hat.svg')
    // The outer <g transform="scale(0.5)"> wrapper is baked into every group so the inline paths render as drawn.
    assert.ok(g.transform.startsWith('scale(0.5) '), 'the scale(0.5) wrapper is baked into the transform')
  }
})

test('every wordmark d string appears verbatim in wordmark-on-light.svg', () => {
  assert.equal(WORDMARK.groups.length, 2)
  for (const g of WORDMARK.groups) {
    assert.ok(g.d && g.d.length > 0, 'd is non-empty')
    assert.ok(wordmarkSvg.includes(g.d), 'd copied byte for byte from wordmark-on-light.svg')
  }
})

test('wordmark groups are tagged d (coral) and ibs (ink)', () => {
  const roles = WORDMARK.groups.map((g) => g.role)
  assert.deepEqual(roles, ['d', 'ibs'])
  const dGroup = WORDMARK.groups.find((g) => g.role === 'd')
  const ibsGroup = WORDMARK.groups.find((g) => g.role === 'ibs')
  assert.equal(dGroup.fill.toUpperCase(), '#E8482A')
  assert.equal(ibsGroup.fill.toUpperCase(), '#23212B')
})

test('viewBoxes match the v3 assets', () => {
  assert.equal(MASCOT.viewBox, '45 38 2476 2182')
  assert.equal(WORDMARK.viewBox, '164 2226 2357 953')
})
