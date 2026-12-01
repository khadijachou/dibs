// Every sw_* key (Switch pool, v1.9) exists in en, fr and es with the same {placeholders}, no em dash and no "!".
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DICTS } from './i18n.js'

const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

test('sw_* keys are complete and consistent across en, fr, es', () => {
  const keys = Object.keys(DICTS.en).filter((k) => k.startsWith('sw_'))
  assert.ok(keys.length >= 45, `expected the full switch string set, got ${keys.length}`)
  for (const k of keys) {
    const en = DICTS.en[k]
    assert.ok(en && typeof en === 'string', `en missing ${k}`)
    const p = ph(en)
    for (const l of ['fr', 'es']) {
      const v = DICTS[l][k]
      assert.ok(v && typeof v === 'string', `${l} missing ${k}`)
      // fr/es spread ...en, so an untranslated key would read back the English string: every sw_* must be translated.
      assert.notEqual(v, en, `${k} ${l} is not translated (same as en)`)
      assert.deepEqual(ph(v), p, `${k} ${l} placeholders differ`)
      assert.ok(!v.includes('—'), `${k} ${l} has an em dash`)
      assert.ok(!v.includes('!'), `${k} ${l} has "!"`)
    }
    assert.ok(!en.includes('—') && !en.includes('!'), `${k} en punctuation`)
  }
})
