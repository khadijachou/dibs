// Dibs 2.0 part 22 guard (Insights, My look and the How to earn XP sheet in the 2.0 style, display only). This test
// protects the three things the restyle must not break: the week-count plural reads "1 week" not "1 weeks" in all three
// languages, the new strings exist in en, fr and es with no em dash or "!", and lib/insights (the numbers behind the
// Insights page) is not touched by this commit.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { makeT } from './i18n.js'
import { insights, goalWeekly, longestRunWeeks, monthShareStats, compactNim, weekStart } from './insights.js'

const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

// ---- 1. The longest-run plural: a single week reads "1 week", two or more "{n} weeks", in every language ----
const PLURAL = {
  en: { one: '1 week', two: '2 weeks' },
  fr: { one: '1 semaine', two: '2 semaines' },
  es: { one: '1 semana', two: '2 semanas' },
}

test('part 22: the week count is "1 week" / "2 weeks" in en, fr and es', () => {
  for (const l of ['en', 'fr', 'es']) {
    assert.equal(T[l]('ins_run_n_one'), PLURAL[l].one, `${l} ins_run_n_one`)
    assert.equal(T[l]('ins_run_n_other', { n: 2 }), PLURAL[l].two, `${l} ins_run_n_other`)
    // The other form never shows a bare "1": there is no "{n}" in the _one key.
    assert.ok(!T[l]('ins_run_n_one').includes('{n}'), `${l} _one has a placeholder`)
  }
})

// ---- 2. The new keys: present in en, fr and es, same placeholders, no em dash, no "!" ----
const NEW_KEYS = ['look_intro', 'look_ring_prev', 'xp_pill', 'ins_run_n_one', 'ins_run_n_other']

test('part 22: every new key is in en, fr and es with the same placeholders, no em dash, no "!"', () => {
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

// ---- 3. lib/insights is unchanged by this commit (the Insights numbers are display-only here) ----
// The sha256 of src/lib/insights.js as it stood for part 21. A change to the file (logic or wording) breaks this on
// purpose: part 22 touches only the display, so if insights.js must change, that is a different kind of commit.
const INSIGHTS_HASH = '76b3099fc18986cf8903db2e41463964cc339430f490f832d503e8d4a7c0f994'

test('part 22: lib/insights.js is not touched (display-only restyle)', () => {
  const src = readFileSync(new URL('./insights.js', import.meta.url), 'utf8')
  const h = createHash('sha256').update(src).digest('hex')
  assert.equal(h, INSIGHTS_HASH, 'lib/insights.js changed: part 22 is display only, do not edit the Insights numbers here')
  // The exported functions the screens read are still exported (names, not just the hash).
  for (const fn of [insights, goalWeekly, longestRunWeeks, monthShareStats, compactNim, weekStart]) {
    assert.equal(typeof fn, 'function')
  }
})
