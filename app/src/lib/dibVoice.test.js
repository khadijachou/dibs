import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DIB_SCREENS, REVEAL_BEFORE_END, words, wordTimes } from './dibVoice.js'
import { makeT } from './i18n.js'

// The i18n line each built screen's bubble shows, so the stored word counts are checked against the real copy. Screen
// 6's voice speaks the anonymous line (no name); the name, when there is one, is typed in on top (Onboarding), so the
// stored counts are checked against ob2_ready_anon, the line the voice actually says.
const LINE = { 1: 'ob2_hello', 2: 'ob2_pick', 3: 'ob2_how', 4: 'ob2_name', 5: 'ob2_stats', 6: 'ob2_ready_anon' }
const LANGS = ['en', 'fr', 'es']
const BUILT = [1, 2, 3, 4, 5, 6] // every onboarding screen is drawn now (parts 3a + 3b)

test('every screen has the three languages, and times line up with counts where counts exist', () => {
  for (const n of Object.keys(DIB_SCREENS)) {
    for (const lang of LANGS) {
      const s = DIB_SCREENS[n][lang]
      assert.ok(s && Array.isArray(s.times) && s.times.length, `screen ${n} ${lang} has times`)
      for (const [a, b] of s.times) assert.ok(b > a, `screen ${n} ${lang}: window ${a}-${b} ends after it starts`)
      if (s.counts) assert.equal(s.counts.length, s.times.length, `screen ${n} ${lang}: one count per window`)
    }
  }
})

test('built screens: the phrase counts add up to the i18n line word count, exactly', () => {
  for (const n of BUILT) {
    for (const lang of LANGS) {
      const t = makeT(lang)
      const line = t(LINE[n])
      const { counts } = DIB_SCREENS[n][lang]
      const sum = counts.reduce((a, b) => a + b, 0)
      assert.equal(sum, words(line).length, `screen ${n} ${lang}: counts sum ${sum} vs ${words(line).length} words in "${line}"`)
    }
  }
})

test('wordTimes: one time per word, monotonic, each phrase word lands before its window ends', () => {
  for (const n of BUILT) {
    for (const lang of LANGS) {
      const t = makeT(lang)
      const line = t(LINE[n])
      const phrase = DIB_SCREENS[n][lang]
      const out = wordTimes(line, phrase)
      assert.equal(out.length, words(line).length, `screen ${n} ${lang}: a time for every word`)
      for (let i = 1; i < out.length; i++) {
        assert.ok(out[i].time >= out[i - 1].time - 1e-9, `screen ${n} ${lang}: times are monotonic at ${i}`)
      }
      // The last word of every window lands at or before window.end - REVEAL_BEFORE_END.
      let idx = 0
      phrase.times.forEach(([, end], k) => {
        idx += phrase.counts[k]
        const lastInPhrase = out[idx - 1]
        assert.ok(lastInPhrase.time <= end - REVEAL_BEFORE_END + 1e-9, `screen ${n} ${lang}: phrase ${k} last word before its end`)
      })
    }
  }
})

test('wordTimes: a one-word phrase sits at its window start', () => {
  const out = wordTimes('Solo', { times: [[0.4, 1.2]], counts: [1] })
  assert.equal(out.length, 1)
  assert.equal(out[0].time, 0.4)
})

test('wordTimes: leftover words (count mismatch) join the last reveal instead of being dropped', () => {
  const out = wordTimes('one two three', { times: [[0, 1]], counts: [1] })
  assert.equal(out.length, 3)
  assert.equal(out[1].time, out[0].time)
  assert.equal(out[2].time, out[0].time)
})
