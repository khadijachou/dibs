// v1.11.1 part 4b "Your year with Dibs" strings: every yr_ key is in en, fr and es with the same {placeholders}, no em
// dash and no "!" (Dibs! is a stamp, never a key). The fr colon carries a no-break space (French typography).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeT } from './i18n.js'

const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

const KEYS = [
  'yr_entry', 'yr_entry_sub', 'yr_see', 'yr_pill', 'yr_saved', 'yr_started', 'yr_cards_got', 'yr_gift_name', 'yr_of',
  'yr_made_one', 'yr_made_other', 'yr_reached_one', 'yr_reached_other', 'yr_run_one', 'yr_run_other', 'yr_first',
  'yr_cards', 'yr_card_one', 'yr_card_other', 'yr_gift_one', 'yr_gift_other', 'yr_first_card', 'yr_first_card_line',
  'yr_pool', 'yr_pool_line', 'yr_badges', 'yr_share_title', 'yr_share_saved', 'yr_share_btn', 'yr_share_note', 'yr_next',
]

test('every yr_ key is in en, fr and es with the same placeholders, no em dash, no "!"', () => {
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

test('the fr colon carries a no-break space', () => {
  assert.ok(T.fr('yr_first').includes(' :'), 'fr yr_first has a no-break space before the colon')
})

test('yr_share_note names what the image never carries (address, codes), in all three', () => {
  for (const l of ['en', 'fr', 'es']) {
    const v = T[l]('yr_share_note').toLowerCase()
    const hit = l === 'fr' ? 'adresse' : l === 'es' ? 'direcci' : 'address'
    assert.ok(v.includes(hit), `${l} mentions the address`)
  }
})
