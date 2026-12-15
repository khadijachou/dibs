// The splash greeting decision (screens/Splash.jsx greetingKey): returning = onboarded with a saved name shows
// splash_back with {name}; otherwise the tagline (splash_tag). Splash.jsx is JSX, so the pure helper is read out
// of the source as text and evaluated on its own (no React, no DOM).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeT } from './i18n.js'

const src = readFileSync(new URL('../screens/Splash.jsx', import.meta.url), 'utf8')
const m = src.match(/export (function greetingKey[\s\S]*?\n\})/)
assert.ok(m, 'greetingKey is an exported function in Splash.jsx')
const greetingKey = new Function('return ' + m[1])() // eslint-disable-line no-new-func

test('onboarded with a name: splash_back with the name', () => {
  assert.deepEqual(greetingKey({ onboarded: true, name: 'Yasmine' }), { key: 'splash_back', params: { name: 'Yasmine' } })
})

test('onboarded without a name: the tagline', () => {
  assert.deepEqual(greetingKey({ onboarded: true, name: '' }), { key: 'splash_tag', params: null })
  assert.deepEqual(greetingKey({ onboarded: true, name: '   ' }), { key: 'splash_tag', params: null })
  assert.deepEqual(greetingKey({ onboarded: true, name: null }), { key: 'splash_tag', params: null })
})

test('not onboarded: the tagline even with a saved name', () => {
  assert.deepEqual(greetingKey({ onboarded: false, name: 'Yasmine' }), { key: 'splash_tag', params: null })
})

test('the name is trimmed', () => {
  assert.deepEqual(greetingKey({ onboarded: true, name: '  Léa  ' }), { key: 'splash_back', params: { name: 'Léa' } })
})

test('splash_back exists in all three locales and carries {name}', () => {
  for (const lang of ['en', 'fr', 'es']) {
    const out = makeT(lang)('splash_back', { name: 'Yasmine' })
    assert.ok(out.includes('Yasmine'), `${lang} splash_back renders the name`)
    assert.ok(!out.includes('{name}'), `${lang} splash_back has no leftover placeholder`)
    assert.ok(!out.includes('!'), `${lang} splash_back has no exclamation mark`)
  }
})
