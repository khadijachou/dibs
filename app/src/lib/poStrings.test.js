// v1.10 "Your rewards" (part 2): every po_ key is in en, fr and es with the same {placeholders}, no em dash, no "!".
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeT, DICTS } from './i18n.js'

const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

const KEYS = [
  'po_title', 'po_total', 'po_from', 'po_in7', 'po_since_line', 'po_next_short', 'po_run', 'po_today', 'po_dash',
  'po_fill', 'po_r30', 'po_rall', 'po_bygoal', 'po_bygoal_sub', 'po_about', 'po_bygoal_cap', 'po_visits',
  'po_visits_sub', 'po_more', 'po_first_title', 'po_first_body', 'po_none_title', 'po_none_body', 'po_sw',
  'po_partial', 'po_stopped', 'po_as_of',
  // v1.10 part 3 / 3b
  'po_row', 'po_gap', 'po_gap_one', 'po_away', 'po_chip_all', 'po_chip_dep', 'po_chip_rw', 'po_chip_cards', 'po_filter_empty',
  // v1.10.2 part two
  'po_read', 'po_badges', 'po_badge_next', 'po_badge_all', 'po_how', 'po_how_1', 'po_how_2', 'po_how_3', 'po_how_faq',
  // v1.10.2 part two (part 2): recap pool line and share image
  'po_share', 'po_share_title', 'po_share_go', 'po_share_note', 'po_share_text',
  'po_recap', 'po_recap_since', 'po_img_label', 'po_img_earned', 'po_img_pool', 'po_img_note',
]

test('every po_ key is in en, fr and es with the same placeholders, no em dash, no "!"', () => {
  for (const k of KEYS) {
    const en = T.en(k)
    assert.ok(en && en !== k, `en missing ${k}`)
    const p = ph(en)
    for (const l of ['en', 'fr', 'es']) {
      const v = T[l](k)
      assert.ok(v && v !== k, `${l} missing ${k}`)
      assert.deepEqual(ph(v), p, `${k} ${l} placeholders`)
      assert.ok(!v.includes('—'), `${k} ${l} em dash`)
      assert.ok(!v.includes('!'), `${k} ${l} "!"`)
    }
  }
})

test('no stray po_ key exists in one language but not another', () => {
  const keysOf = (d) => Object.keys(d).filter((k) => k.startsWith('po_')).sort()
  assert.deepEqual(keysOf(DICTS.fr), keysOf(DICTS.en))
  assert.deepEqual(keysOf(DICTS.es), keysOf(DICTS.en))
})
