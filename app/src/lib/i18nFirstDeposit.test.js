// First deposit (2.1.16) strings: every fd_ key (and the changed home_dib_start) exists in en, fr and es with the same
// {placeholders}, no em dash, and no "!" except fd_dib_back (the one friendly welcome-back line the spec allows).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeT } from './i18n.js'

const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

const KEYS = [
  'fd_band', 'fd_chip_small', 'fd_chip_wallet', 'fd_safe', 'fd_later', 'fd_not_started', 'fd_add_first',
  'fd_cap_first', 'fd_low_title', 'fd_low_title_staker', 'fd_dib_back', 'fd_dq_first', 'home_dib_start',
]
const BANG_OK = new Set(['fd_dib_back'])

test('every first-deposit key is in en, fr and es with the same placeholders, no em dash, no stray "!"', () => {
  for (const k of KEYS) {
    const en = T.en(k)
    assert.ok(en && en !== k, `en missing ${k}`)
    const p = ph(en)
    for (const l of ['en', 'fr', 'es']) {
      const v = T[l](k)
      assert.ok(v && v !== k, `${l} missing ${k}`)
      assert.deepEqual(ph(v), p, `${k} ${l} placeholders`)
      assert.ok(!v.includes('—'), `${k} ${l} em dash`)
      if (!BANG_OK.has(k)) assert.ok(!v.includes('!'), `${k} ${l} "!"`)
    }
  }
})

test('the French welcome-back line keeps the no-break space before "!"', () => {
  assert.ok(T.fr('fd_dib_back').includes(' !'), 'nbsp before fr "!"')
})
