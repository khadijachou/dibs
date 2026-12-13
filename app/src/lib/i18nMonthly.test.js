// Dibs 2.0 part 7a: the monthly-challenge strings exist in en, fr and es with the same {placeholders}, no em dash and no
// "!". Plus the fr reward line reads "badge de décembre" / "badge d'avril" once the month word is folded in (subMonth).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeT } from './i18n.js'
import { subMonth } from './monthly.js'

const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

const KEYS = ['month_tag', 'month_done', 'month_title', 'month_sub', 'month_home', 'badge_group_monthly', 'badge_month_name', 'badge_month_how']

test('every monthly key is in en, fr and es with the same placeholders, no em dash, no "!"', () => {
  for (const k of KEYS) {
    const en = T.en(k)
    assert.ok(en && en !== k, `en missing ${k}`)
    const p = ph(en)
    for (const l of ['fr', 'es']) {
      const v = T[l](k)
      assert.ok(v && v !== k, `${l} missing ${k}`)
      assert.deepEqual(ph(v), p, `${k} ${l} placeholders`)
      assert.ok(!v.includes('—'), `${k} ${l} em dash`)
      assert.ok(!v.includes('!'), `${k} ${l} "!"`)
    }
    assert.ok(!en.includes('—') && !en.includes('!'), `${k} en`)
  }
})

test('the fr reward line elides "de" before a vowel month', () => {
  const dec = T.fr('month_sub', { date: '31 décembre', month: subMonth('2026-12', 'fr'), xp: 50 })
  assert.ok(dec.includes('badge de décembre'), dec)
  const apr = T.fr('month_sub', { date: '30 avril', month: subMonth('2026-04', 'fr'), xp: 50 })
  assert.ok(apr.includes("badge d'avril"), apr)
  // en and es keep their own shape.
  assert.ok(T.en('month_sub', { date: 'December 31', month: subMonth('2026-12', 'en'), xp: 50 }).includes('December badge'))
  assert.ok(T.es('month_sub', { date: '31 de diciembre', month: subMonth('2026-12', 'es'), xp: 50 }).includes('insignia de diciembre'))
})

test('the fr colon carries a no-break space', () => {
  assert.ok(T.fr('month_sub').includes(' :'), 'month_sub fr nbsp')
  assert.ok(T.fr('month_home').includes(' :'), 'month_home fr nbsp')
})
