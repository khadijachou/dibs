// Dibs 2.0.2 "Collection" guard: the feature is display only. (1) Done.jsx keeps every frozen handler and its code
// entrance block verbatim, with exactly one added hook (the stamp moment). (2) badges.js is byte-for-byte unchanged
// (no badge rule moved). (3) the new collection files never touch the gift-card code and never call toast or console.
// (4) the new strings exist in all three languages, with no em dash and no "!".
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { DICTS } from './i18n.js'

const SRC = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, SRC), 'utf8')
const ROOT = new URL('../../', SRC).pathname
const BASE = 'e8ac4ce' // Dibs 2.0.1, the base of this branch

const DONE = read('screens/Done.jsx')

// (1) Done.jsx: the frozen entrance block and the handlers from the STEP 0 report, verbatim.
const FROZEN = [
  // The code entrance (session-only, reopen shows everything at once, the cheer + voice, the 2.4 s settle).
  'const wasShown = (id) => { try { return sessionStorage.getItem(SHOWN_KEY(id)) === \'1\' } catch { return false } }',
  'const markShown = (id) => { try { sessionStorage.setItem(SHOWN_KEY(id), \'1\') } catch { /* display only */ } }',
  'if (wasShown(goalId)) return // reopened this session: everything at once, no entrance, no sound',
  'markShown(goalId)',
  "enqueueMoment('card_redeemed', { goalId })",
  "playMomentVoice('card_ready', lang)",
  'const settle = setTimeout(() => setEnter(false), 2400)',
  // Money / flow handlers: the poll saving the redemption, copy (the code never reaches a log), reveal, the bar buttons.
  'updateGoal(address, goalId, { payment: { ...g.payment, redemption: r } })',
  'const copy = async (text, toastKey) => { if (text && (await copyText(text))) { toast(t(toastKey)); playClink() } }',
  'const toggleShow = () => { const next = !show; setShow(next); if (next) { setRevealN((n) => n + 1); playTing() } }',
  "onClick={() => copy(copyValue, 'done_copied')}",
  "onClick={() => reset('home')}",
  "onClick={() => reset('catalog')}",
  'onClick={doMarkSent}',
  'onClick={doSendInDibs}',
]

test('Done.jsx keeps every frozen handler and the entrance block verbatim', () => {
  for (const expr of FROZEN) assert.ok(DONE.includes(expr), `missing verbatim in Done.jsx: ${expr}`)
})

test('Done.jsx adds exactly the one stamp-moment hook', () => {
  assert.ok(DONE.includes('import StampMoment from'), 'StampMoment is imported')
  assert.ok(DONE.includes('<StampMoment {...stampMoment} onSee={seeStamp} onClose={closeStamp} />'), 'the moment renders')
  assert.ok(DONE.includes('markBrandStamped(brandKey); setStampMoment(view)'), 'it is stored once per brand on appear')
  // The hook never fires in a Lab preview of Done.
  assert.ok(DONE.includes('if (lab || !goal || !final || stampFiredRef.current) return undefined'), 'Lab previews are excluded')
  // It is a single added effect: setStampMoment appears only in the hook and its reset, never inside the entrance effect.
  assert.equal((DONE.match(/setStampMoment\(/g) || []).length, 3) // the view, close, and See all reset
})

// (2) badges.js byte-for-byte unchanged: no set-badge rule moved for this feature. Dibs 2.1.5 (real-shares) edited one
// thing in badges.js: the shareEarns comment and definition (the share-result gate, which is not a badge rule), so that
// block is carved out of the comparison. Everything else, including every add() rule, must still match 2.0.1 exactly.
const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex')
const withoutShareEarns = (s) => {
  const lines = s.split('\n')
  const start = lines.findIndex((l) => l.trim().startsWith('// Spread the word'))
  const end = lines.findIndex((l) => l.trim().startsWith('export const shareEarns'))
  if (start === -1 || end === -1 || end < start) return s
  lines.splice(start, end - start + 1)
  return lines.join('\n')
}
// Dibs 2.2 (chip in): one new set-badge rule is added, the "Chipped in" badge, earned on the first confirmed chip-in.
// It is carved out here (the BADGES entry, the chipSent parameter threaded through evaluate/check, and the one
// add('chipped') line) so this freeze still proves every OTHER set-badge rule is byte-for-byte unchanged.
const withoutChip = (s) => s
  .replace(/\n\s*\{ id: 'chipped',[^\n]*/, '')
  .replace(/\n\s*if \(Number\(chipSent\) > 0\) add\('chipped'\)[^\n]*/, '')
  .replace(/, chipSent = 0/g, '')
  .replace(/, chipSent\b/g, '')
const frozenBadges = (s) => withoutChip(withoutShareEarns(s))
test('badges.js is byte-for-byte unchanged vs 2.0.1 (apart from the 2.1.5 shareEarns gate and the 2.2 chipped badge)', () => {
  const now = read('lib/badges.js')
  const base = execSync(`git -C ${ROOT} show ${BASE}:app/src/lib/badges.js`, { encoding: 'utf8' })
  assert.equal(sha(frozenBadges(now)), sha(frozenBadges(base)), 'lib/badges.js changed outside shareEarns and the chipped badge')
})

// (3) The new collection files never carry the gift-card code and never call toast or console. The moment is built
// from the collection data (brand, counts), never from the redemption.
const NEW_FILES = ['lib/collection.js', 'components/Stamp.jsx', 'components/StampMoment.jsx', 'screens/Collection.jsx']
test('the new files never touch the code and never call toast or console', () => {
  for (const f of NEW_FILES) {
    const src = read(f)
    assert.ok(!/\btoast\s*\(/.test(src), `${f} calls toast`)
    assert.ok(!/\bconsole\./.test(src), `${f} calls console`)
    // The date (redemption?.at) is fine; the code/pin/link must never appear.
    for (const bad of [/copyValue/, /\.code\b/, /\.pin\b/, /redemption\??\.(code|pin|link)/]) {
      assert.ok(!bad.test(src), `${f} references the code (${bad})`)
    }
  }
})

// (4) The new strings: present in en, fr and es, no em dash, no exclamation mark.
const COLL_KEYS = Object.keys(DICTS.en).filter((k) => k.startsWith('coll_'))
test('every new string exists in all three languages', () => {
  assert.ok(COLL_KEYS.length >= 20, 'the collection strings are present')
  for (const k of COLL_KEYS) for (const lang of ['en', 'fr', 'es']) {
    assert.equal(typeof DICTS[lang][k], 'string', `${lang}.${k} missing`)
    assert.ok(DICTS[lang][k].length > 0, `${lang}.${k} empty`)
  }
})

test('the new strings carry no em dash and no exclamation mark', () => {
  for (const k of COLL_KEYS) for (const lang of ['en', 'fr', 'es']) {
    const v = DICTS[lang][k]
    assert.ok(!v.includes('—'), `${lang}.${k} has an em dash`)
    assert.ok(!v.includes('!'), `${lang}.${k} has an exclamation mark`)
  }
})
