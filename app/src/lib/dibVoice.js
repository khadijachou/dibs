// Dib talking (Dibs 2.0 onboarding): pure timing + a small voice player. No React here.
//
// For each onboarding screen (1..6) and language (en/fr/es) we keep, measured from the start of the voice file:
//   times:  one [start, end] window per spoken phrase, in order.
//   counts: the number of words in each phrase (same length as times), so wordTimes can hand each word a reveal time
//           without the text being duplicated here: the line itself comes from i18n at render.
// Screens 4, 5 and 6 keep their windows for completeness; their per-phrase word counts arrive with the copy in part 3b
// (those screens are not drawn yet), so `counts` is omitted there and wordTimes is never called for them in this part.
//
// Phrase splits (for the record, in order):
//   1  "Hi," / "I'm Dib!" / rest        fr "Bonjour," / "je suis Dib !" / "Je vous aide a epargner" / "pour ce qui vous fait envie."
//   2  question / instruction
//   3  en first sentence / second       fr "Epargner avec Dibs," / "c'est simple !" / "Voici comment ca marche."   es one phrase
export const DIB_SCREENS = {
  1: {
    en: { times: [[0.00, 0.52], [0.70, 1.34], [1.74, 4.14]], counts: [1, 2, 8] },
    fr: { times: [[0.00, 0.77], [0.86, 1.87], [2.14, 3.46], [3.55, 4.85]], counts: [1, 4, 5, 6] },
    es: { times: [[0.14, 0.54], [0.69, 1.38], [1.75, 4.34]], counts: [1, 2, 9] },
  },
  2: {
    en: { times: [[0.00, 1.27], [1.63, 3.13]], counts: [5, 6] },
    fr: { times: [[0.00, 1.43], [1.78, 3.68]], counts: [6, 5] },
    es: { times: [[0.14, 1.43], [1.81, 3.66]], counts: [4, 5] },
  },
  3: {
    en: { times: [[0.00, 1.87], [2.04, 2.95]], counts: [5, 4] },
    fr: { times: [[0.10, 1.22], [1.33, 2.08], [2.28, 3.50]], counts: [3, 3, 4] },
    es: { times: [[0.11, 2.91]], counts: [7] },
  },
  // 4  name:  "What should I call you?"           fr one phrase            es one phrase
  // 5  stats: question / "It's anonymous."
  // 6  ready: greeting / "Let's call dibs…"        the voice says the anon line (no name); on screen 6 the name is typed
  //         into the pause after the greeting, so its words ride the first window (Onboarding builds that phrase).
  4: { en: { times: [[0.10, 1.30]], counts: [5] }, fr: { times: [[0.10, 1.75]], counts: [7] }, es: { times: [[0.11, 1.28]], counts: [5] } },
  5: { en: { times: [[0.07, 2.17], [2.48, 3.39]], counts: [9, 2] }, fr: { times: [[0.11, 2.18], [2.53, 3.33]], counts: [7, 2] }, es: { times: [[0.14, 2.17], [2.45, 3.18]], counts: [5, 2] } },
  6: { en: { times: [[0.09, 1.43], [1.49, 3.33]], counts: [4, 7] }, fr: { times: [[0.09, 3.25]], counts: [9] }, es: { times: [[0.06, 1.72], [2.13, 4.44]], counts: [3, 6] } },
}

// A word is revealed this long before its phrase ends, so the last word of a phrase lands just under the window's end.
export const REVEAL_BEFORE_END = 0.15

// Split a line into pieces, keeping the separators, so a caller can rebuild it exactly (French keeps its no-break
// space before ! ? :). \s in JS already covers the no-break space, so a token is never half a word.
export function splitLine(line) {
  return String(line || '').split(/(\s+)/).filter((p) => p.length).map((p) => ({ text: p, space: /^\s+$/.test(p) }))
}
export function words(line) {
  return splitLine(line).filter((p) => !p.space).map((p) => p.text)
}

// Each word's reveal time (seconds from the voice file start). Inside a phrase, the words are spread evenly from the
// phrase start to REVEAL_BEFORE_END before its end (a one-word phrase sits at its start). Returns one entry per word of
// the line, in order: { word, time }. If the phrases do not add up to the line's word count, the leftover words join the
// last phrase at its last reveal time (so nothing is dropped); callers check the fit with the test below.
export function wordTimes(line, phrase) {
  const ws = words(line)
  const { times = [], counts = [] } = phrase || {}
  const out = []
  let idx = 0
  for (let k = 0; k < times.length; k++) {
    const [s, e] = times[k]
    const n = counts[k] ?? 0
    const last = Math.max(s, e - REVEAL_BEFORE_END)
    for (let i = 0; i < n && idx < ws.length; i++) {
      const t = n <= 1 ? s : s + (last - s) * (i / (n - 1))
      out.push({ word: ws[idx], time: t })
      idx++
    }
  }
  const tail = out.length ? out[out.length - 1].time : 0
  while (idx < ws.length) { out.push({ word: ws[idx], time: tail }); idx++ }
  return out
}

// ---- The voice player -----------------------------------------------------------------------------------------------
// Plays /vo/{lang}/dib-{n}.mp3 with an HTMLAudioElement. It follows the app's Sound rules: silent when dibs.sound is
// 'off' (lib/sound.js soundOff), never throws, and on screen 1 the browser blocks autoplay (no tap yet) so play()
// rejects and we report 'blocked' (the words still type on their timer; the speaker badge invites a tap). Only one line
// plays at a time; stopVoice() ends it at once (Continue, Back, Skip, the page hidden).
import { soundOff } from './sound.js'

export const voUrl = (lang, n) => `/vo/${lang}/dib-${n}.mp3`

let current = null
export function stopVoice() {
  if (!current) return
  try { current.pause(); current.removeAttribute('src'); current.load() } catch { /* already gone */ }
  current = null
}

// Warm the next screen's file so it is ready when we get there. No sound, failures ignored.
export function preloadVoice(lang, n) {
  try { const a = new Audio(); a.preload = 'auto'; a.src = voUrl(lang, n) } catch { /* no Audio: nothing to warm */ }
}

// Start a line. Returns a promise that settles to 'playing', 'blocked' (autoplay refused, e.g. screen 1 before a tap),
// or 'silent' (Sound off or no Audio). Never rejects.
export function playVoice(lang, n) {
  stopVoice()
  if (soundOff()) return Promise.resolve('silent')
  try {
    const a = new Audio(voUrl(lang, n))
    a.preload = 'auto'
    current = a
    const p = a.play()
    if (p && typeof p.then === 'function') return p.then(() => 'playing', () => 'blocked')
    return Promise.resolve('playing')
  } catch { return Promise.resolve('silent') }
}
