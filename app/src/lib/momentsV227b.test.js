// Dibs 2.0 part 27b guard: the remaining sheets and moments (Join boards, the four Friends sheets, the rank-up sheet,
// the milestone pop, the badge stamp, the gift reveal) were redrawn in the 2.0 chunky style. The restyle is display
// only, so (1) every handler and disabled rule from the part 27b STEP 0 report must survive verbatim, (2) no toast or
// console call in the gift-reveal flow may ever receive the decrypted gift code, and (3) the BadgeStamp and Milestone
// timing constants must be unchanged.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const SRC = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, SRC), 'utf8')
const walk = (dir = '') => readdirSync(new URL(dir, SRC), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}${d.name}/`) : [`${dir}${d.name}`]))

const FRIENDS = read('components/FriendsParts.jsx')
const LOOK = read('components/LookParts.jsx')
const MILE = read('components/Milestone.jsx')
const STAMP = read('components/BadgeStamp.jsx')
const REVEAL = read('components/GiftReveal.jsx')
const FLIP = read('components/CardFlip.jsx')
const DARK = read('theme-dark.css')

// (1) Every handler / disabled expression from the STEP 0 report, verbatim in the restyled source.
const EXPECT = [
  // Join boards: the name field, the three board/level switches, the primary (same disabled rule) and "never".
  [FRIENDS, 'onChange={(e) => setName(e.target.value)}'],
  [FRIENDS, 'onClick={() => setFriends((v) => !v)}'],
  [FRIENDS, 'onClick={() => setGlobal((v) => !v)}'],
  [FRIENDS, 'onClick={() => setShareLvl((v) => !v)}'],
  [FRIENDS, 'disabled={busy || nameMissing || (!friends && !global)} onClick={join}'],
  [FRIENDS, 'onClick={never}'],
  // Confirm sheet: the confirm (danger keeps the danger variant, never coral) and its busy-disable.
  [FRIENDS, "variant={danger ? 'danger' : 'primary'}"],
  [FRIENDS, 'disabled={busy} onClick={go}'],
  // Amount consent: confirm and keep-it-off.
  [FRIENDS, 'onClick={onConfirm}'],
  // Add by code: the code field and the send button with its length rule.
  [FRIENDS, 'onChange={(e) => setCode(e.target.value.toUpperCase())}'],
  [FRIENDS, 'disabled={busy || normalized.length < 4} onClick={send}'],
  // Profile back: the continue button.
  [FRIENDS, "onClick={onClose}>{t('redeem_continue')}"],
  // Rank-up sheet: the choose-your-look CTA and the reached-rank highlight.
  [LOOK, 'onClick={onChoose}'],
  [LOOK, "r.id === rank ? ' is-new'"],
  // Milestone pop: the same ms text key (with the name variant) and role="status".
  [MILE, 'role="status"'],
  [MILE, 'ms_${milestone}${name ? \'_name\' : \'\'}'],
  // Badge stamp: the four taps (level main, level share, badge main, badge share).
  [STAMP, "onClick={() => { close(); go('profile') }}"],
  [STAMP, 'onClick={openBoards}'],
  [STAMP, 'onClick={open}'],
  // Gift reveal: open, close, the frozen copy handlers, and thanks with its busy-disable.
  [REVEAL, 'onClick={open}'],
  [REVEAL, 'onClick={onClose}'],
  [REVEAL, "onClick={() => copy(red.code || red.link, 'done_copied')}"],
  [REVEAL, "onClick={() => copy(red.pin, 'done_pin_copied')}"],
  [REVEAL, 'disabled={busy} onClick={say}'],
  // Gift reveal: the box is still decrypted by the frozen open effect, not re-derived.
  [REVEAL, 'openBox(gift.box, aad)'],
]

test('every handler and disabled expression from the part 27b report survives verbatim', () => {
  for (const [src, expr] of EXPECT) assert.ok(src.includes(expr), `missing verbatim: ${expr}`)
})

// (2) No toast or console call in the gift-reveal flow ever receives the decrypted code (red / code / pin / link). The
// code only ever flows into copy() -> copyText(); toast() only ever carries a translation key.
test('no toast or console call in GiftReveal or CardFlip receives the gift code', () => {
  for (const [name, src] of [['GiftReveal', REVEAL], ['CardFlip', FLIP]]) {
    assert.ok(!/\btoast\s*\([^)]*\b(?:red|\.code|\.pin|\.link)\b/.test(src), `${name}: a toast carries the code`)
    assert.ok(!/console\.[a-z]+\s*\([^)]*\b(?:red|\.code|\.pin|\.link)\b/.test(src), `${name}: a console call carries the code`)
  }
})

// (2b) The Lab-only preview code never rides on the gift object (gifts come from the Friends server): GiftReveal reads
// labRed from its own prop, and only Lab.jsx ever passes a labRed prop.
test('labRed is a separate prop, never read from the gift, and only Lab passes it', () => {
  assert.ok(!/gift\s*[?.]?\.?labRed|gift\?\.labRed|gift\.labRed/.test(REVEAL), 'GiftReveal must not read labRed off the gift')
  assert.ok(/\blabRed\b/.test(REVEAL), 'GiftReveal takes a labRed prop')
  // Grep every source file: the only place that passes a labRed prop (labRed=) is Lab.jsx.
  const passers = walk().filter((f) => /\.jsx?$/.test(f) && !f.includes('.test.') && /labRed=/.test(read(f)))
  assert.deepEqual(passers, ['screens/Lab.jsx'], `only Lab.jsx may pass labRed, saw: ${passers.join(', ')}`)
})

// (3) BadgeStamp and Milestone timing constants are unchanged: the stamp's show/first-look constants, and the milestone
// pop's ms-in entrance duration (the pop reuses the same entrance the old line had).
test('the BadgeStamp and Milestone timing constants are unchanged', () => {
  assert.ok(STAMP.includes('const SHOW_MS = 4000'), 'badge stamp SHOW_MS')
  assert.ok(STAMP.includes('const FIRST_LOOK_MS = 400'), 'badge stamp FIRST_LOOK_MS')
  assert.ok(/\.ms-pop\s*\{[^}]*animation:\s*ms-in\s+\.5s/.test(DARK), 'milestone pop keeps the ms-in .5s entrance')
})
