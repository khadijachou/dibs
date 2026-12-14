// Dibs 2.0 part 19 (screens/Done.jsx, the card code screen restyled): the new strings exist in all three languages,
// every frozen handler and disabled expression is still in the source verbatim (the restyle only swaps elements and
// wrappers), and the gift card code never reaches a toast or a console call. This test must pass before and after.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeT } from './i18n.js'

const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const src = readFileSync(new URL('../screens/Done.jsx', import.meta.url), 'utf8')

const NEW_KEYS = ['done_reveal', 'done_strip_days', 'done_strip_days_one']

test('the three new part-19 keys are in en, fr and es, same placeholders, no em dash, no "!"', () => {
  for (const k of NEW_KEYS) {
    const en = T.en(k)
    assert.ok(en && en !== k, `en missing ${k}`)
    const p = ph(en)
    for (const l of ['fr', 'es']) {
      const v = T[l](k)
      assert.ok(v && v !== k, `${l} missing ${k}`)
      assert.deepEqual(ph(v), p, `${k} ${l} placeholders`)
    }
    for (const l of ['en', 'fr', 'es']) {
      const v = T[l](k)
      assert.ok(!v.includes('—'), `${k} ${l} em dash`)
      assert.ok(!v.replace(/Dibs!/g, '').includes('!'), `${k} ${l} "!"`)
    }
  }
})

// Every handler / disabled expression that moves money, delivers the gift, or navigates stays exactly as it was. The
// restyle only changed elements, wrappers and class names. Copied verbatim from the screen.
const FROZEN = [
  // reveal / hide: the same toggle, with its playTing + revealN inside.
  'const toggleShow = () => { const next = !show; setShow(next); if (next) { setRevealN((n) => n + 1); playTing() } }',
  'aria-label={t(\'done_reveal\')} onClick={toggleShow}',
  'className="tkt-hide" onClick={toggleShow}',
  // copy: code box, pin box, and the Copy code / Copy link action (copyValue).
  "onClick={() => copy(code, 'done_copied')}",
  "onClick={() => copy(pin, 'done_pin_copied')}",
  "onClick={() => copy(copyValue, 'done_copied')}",
  // open link: an anchor, new tab, same safe target.
  'href={safeLink} target="_blank" rel="noopener noreferrer"',
  // gift send flow: Send in Dibs disabled + onClick, Share, Mark as sent disabled + onClick, Keep it.
  'disabled={sending || delivered || recipientKeys === null || (recipientKeys && recipientKeys.length === 0)}',
  'onClick={doSendInDibs}',
  'onClick={sendGift}',
  'disabled={sending} onClick={doMarkSent}',
  'onClick={keepIt}',
  // the picker and its callback are untouched.
  'onClick={() => setPickerOpen(true)}',
  // bottom bar: Home and Start a new goal keep their resets.
  "onClick={() => reset('home')}",
  "onClick={() => reset('catalog')}",
  // payment ref: open / copy / swap.
  'onClick={() => swapId && setRefOpen((o) => !o)}',
  "onClick={() => copy(hash, 'done_ref_copied')}",
  "onClick={() => copy(swapId, 'done_ref_copied')}",
  // History link.
  "onClick={() => go('history', { focus: 'cards' })}",
]

test('Done.jsx keeps every frozen handler and disabled expression verbatim', () => {
  for (const s of FROZEN) assert.ok(src.includes(s), `missing frozen expression: ${s}`)
})

// The code (code / pin / copyValue / red) never reaches a toast or a console call. There is no console in this
// display-only screen, and every toast carries a translation key, never a code value.
test('Done.jsx never passes the code to a toast or a console call', () => {
  assert.ok(!/console\./.test(src), 'Done.jsx should not call console at all')
  const CODE_IDENTS = /\b(code|copyValue|pin|giftShareText|red\.code)\b/
  for (const line of src.split('\n')) {
    if (line.includes('toast(')) {
      assert.ok(!CODE_IDENTS.test(line.slice(line.indexOf('toast('))), `toast must not carry the code: ${line.trim()}`)
    }
  }
})
