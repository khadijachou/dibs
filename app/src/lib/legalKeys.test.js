// FAQ, Privacy and Terms copy (screens/Faq.jsx, components/LegalText.jsx): every faq_*, privacy_* and terms_* key
// exists in en, fr and es, with the same {placeholders}, no em dash and no "!" (except "Dibs!"). Added with the v1.9.6
// FAQ/Privacy/Terms pass; it guards that the three languages never drift apart on these screens again.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DICTS } from './i18n.js'

const LANGS = ['en', 'fr', 'es']
const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const legalKeys = (d) => Object.keys(d).filter((k) => /^(faq|privacy|terms)_/.test(k))

test('every faq/privacy/terms key in en is present in fr and es, same placeholders', () => {
  const keys = legalKeys(DICTS.en)
  assert.ok(keys.length >= 40, `found ${keys.length} legal keys`)
  for (const k of keys) {
    const want = ph(DICTS.en[k])
    for (const l of ['fr', 'es']) {
      const v = DICTS[l][k]
      assert.ok(typeof v === 'string' && v.length > 0, `${l} missing ${k}`)
      assert.deepEqual(ph(v), want, `${k} ${l} placeholders`)
    }
  }
})

test('no faq/privacy/terms key exists in fr or es without being in en (no leftovers)', () => {
  const enKeys = new Set(legalKeys(DICTS.en))
  for (const l of ['fr', 'es']) {
    for (const k of legalKeys(DICTS[l])) assert.ok(enKeys.has(k), `${l} has ${k} but en does not`)
  }
})

test('no faq/privacy/terms string uses an em dash or a stray "!"', () => {
  for (const l of LANGS) {
    for (const k of legalKeys(DICTS[l])) {
      const v = DICTS[l][k]
      assert.ok(!v.includes('—'), `${k} ${l} em dash`)
      assert.ok(!v.replace(/Dibs!/g, '').includes('!'), `${k} ${l} "!"`)
    }
  }
})

test('the four new v1.9.6 questions and the five Friends privacy blocks are present in all three', () => {
  const expect = [
    'faq_12q', 'faq_12a', 'faq_13q', 'faq_13a', 'faq_14q', 'faq_14a', 'faq_15q', 'faq_15a',
    'privacy_8b1t', 'privacy_8b1_a', 'privacy_8b1_b', 'privacy_8b1_c', 'privacy_8b1',
    'privacy_8b2t', 'privacy_8b2', 'privacy_8b3t', 'privacy_8b3',
    'privacy_8b4t', 'privacy_8b4', 'privacy_8b5t', 'privacy_8b5',
  ]
  for (const k of expect) for (const l of LANGS) {
    assert.ok(typeof DICTS[l][k] === 'string' && DICTS[l][k].length > 0, `${l} missing ${k}`)
  }
  // The old single Friends paragraph is gone in every language.
  for (const l of LANGS) assert.equal(DICTS[l].privacy_8b, undefined, `${l} still has privacy_8b`)
})
