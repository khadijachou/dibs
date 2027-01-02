// Dibs 2.0 part 20 guard (the reading pages in the 2.0 style, display only). This test protects the two things the
// restyle must not break: the new strings exist in all three languages with no em dash or "!", and the behaviour of
// the reading screens is unchanged. "Unchanged" is pinned three ways: the stats consent toggle, the FAQ native-details
// toggle and its "open" deep link, and the news "Show earlier updates" handler must still be in the source verbatim;
// and the Privacy and Terms section texts must hash to the same value they had before the restyle.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { makeT } from './i18n.js'

const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const src = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

// ---- 1. The new keys: present in en, fr and es, same placeholders, no em dash, no "!" ----
const NEW_KEYS = ['prefs_g_look', 'prefs_g_sound', 'prefs_g_privacy', 'acc_dib_lead', 'acc_dib', 'legal_short']

test('part 20: every new key is in en, fr and es with the same placeholders, no em dash, no "!"', () => {
  for (const k of NEW_KEYS) {
    const en = T.en(k)
    assert.ok(en && en !== k, `en missing ${k}`)
    const p = ph(en)
    assert.ok(!en.includes('—') && !en.includes('!'), `${k} en em dash or "!"`)
    for (const l of ['fr', 'es']) {
      const v = T[l](k)
      assert.ok(v && v !== k, `${l} missing ${k}`)
      assert.deepEqual(ph(v), p, `${k} ${l} placeholders`)
      assert.ok(!v.includes('—'), `${k} ${l} em dash`)
      assert.ok(!v.includes('!'), `${k} ${l} "!"`)
    }
  }
})

// ---- 2. The handlers that must stay exactly as they were (expressions copied from the pre-restyle source) ----
test('part 20: the stats consent toggle is unchanged', () => {
  const s = src('../components/StatsConsent.jsx')
  assert.ok(s.includes("const toggle = () => { const next = !on; setConsent(next ? 'yes' : 'no'); setOn(next) }"),
    'the StatsSetting toggle handler changed')
})

test('part 20: the FAQ toggle is the native details/summary and the "open" deep link is unchanged', () => {
  const s = src('../screens/Faq.jsx')
  assert.ok(s.includes('<details'), 'FAQ no longer uses <details> (its native toggle)')
  assert.ok(s.includes('<summary'), 'FAQ no longer uses <summary>')
  assert.ok(s.includes('el.open = true'), 'the FAQ deep-link open changed')
  assert.ok(s.includes("el.scrollIntoView({ block: 'center' })"), 'the FAQ deep-link scroll changed')
})

test('part 20: the news "Show earlier updates" handler and the seen marker are unchanged', () => {
  const s = src('../components/LegalText.jsx')
  assert.ok(s.includes('onClick={() => setAll(true)}'), 'the "Show earlier updates" handler changed')
  assert.ok(s.includes('markNewsSeen()'), 'the news seen marker changed')
})

// ---- 3. The Privacy and Terms section texts are unchanged (display only: not one word edited) ----
const LEGAL_KEYS = [
  ...['lead', '1h', '1b', '2h', '2b', '3h', '3b', '4h', '4b', '5h', '5b', '6h', '6b', '7h', '7b',
    '8h', '8b1t', '8b1_a', '8b1_b', '8b1_c', '8b1', '8b2t', '8b2', '8b3t', '8b3', '8b4t', '8b4', '8b5t', '8b5', '8b6t', '8b6'].map((s) => `privacy_${s}`),
  ...['lead', '1h', '1b', '2h', '2b', '3h', '3b', '4h', '4b', '5h', '5b', '6h', '6b', '7h', '7b', '8h', '8b'].map((s) => `terms_${s}`),
  'legal_updated', 'legal_questions',
]
// The hash of every Privacy/Terms string (en, fr, es). Any wording change breaks this. Updated in Dibs 2.0.1:
// privacy_8b1_c now says the shared avatar is an animal or your Nimiq Pay face (avatars can be animals). Updated in
// Dibs 2.1 "Get it now": terms_1b adds that, with enough NIM in the wallet, a card can be bought now with no saving.
// Dibs 2.2 "Chip in": a sixth Friends-privacy group (privacy_8b6) and an eighth Terms section (terms_8) are added for
// chip in, with LEGAL_UPDATED bumped to 2026-12-29.
// Dibs 2.2.2 "Together, part 2": privacy_8b6 gains one sentence, that a thanks message for a chip in is relayed to that
// friend and kept until they open it (the same model as chip-in and gift messages), with LEGAL_UPDATED bumped to 2027-01-02.
const LEGAL_HASH = '591f7bf5be2d1a41c22646cd564034d501f3e4ad4d265a00e3c6561c7679dab3'

test('part 20: the legal section strings are unchanged (display only)', () => {
  for (const k of LEGAL_KEYS) {
    for (const l of ['en', 'fr', 'es']) {
      const v = T[l](k)
      assert.ok(v && v !== k, `${l} missing ${k}`)
    }
  }
  const canon = JSON.stringify(LEGAL_KEYS.map((k) => [k, T.en(k), T.fr(k), T.es(k)]))
  const h = createHash('sha256').update(canon).digest('hex')
  assert.equal(h, LEGAL_HASH, 'a Privacy or Terms string changed: this is a display-only change, update the texts and LEGAL_UPDATED only when the meaning changes')
})
