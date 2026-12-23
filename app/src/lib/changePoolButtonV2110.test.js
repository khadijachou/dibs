// Dibs 2.1.10 (Change-pool button) guard. Display only: the Savings "Change" link became a secondary ChunkyButton 40
// with the swap icon, and the first-deposit pool card's Change button got the same icon. The condition that shows
// Change, the tap handler, and the whole switch flow are unchanged, so this test freezes both: the button is gated on
// sw.canChange / calls sw.onChange verbatim, canChange is still idle-or-blocked (never while switching), the picker's
// Change still carries the swap icon, and the old plain .sw-change rules are gone (nothing else used them).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { switchState } from './poolSwitch.js'

const SRC = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, SRC), 'utf8')
const STAKE = read('screens/Stake.jsx')
const SWITCH = read('components/SwitchPool.jsx')
const POOL = read('components/PoolPicker.jsx')
const DARK = read('theme-dark.css')
const CHUNKY = read('chunky.css')

const MINT = 'NQ53 M1NT S3JD TAGM CBTK 01PX YD3U B1DE GYHB'

test('the Savings Change control is a secondary ChunkyButton 40 with the swap icon, same condition and onClick', () => {
  // The whole button, gated on sw?.canChange and calling sw.onChange, with the swap Icon before the label.
  assert.ok(STAKE.includes("sw?.canChange && <ChunkyButton variant=\"secondary\" size={40} className=\"sw-change-btn\" onClick={sw.onChange}>"),
    'Change is a secondary ChunkyButton 40 gated on sw?.canChange, onClick sw.onChange')
  assert.ok(/className="sw-change-btn"[^>]*>\s*<Icon name="swap"/.test(STAKE), 'the swap icon sits before the label')
  assert.ok(STAKE.includes("{t('sw_change')}"), 'the label is still the sw_change string')
  // The old plain <button className="sw-change"> is gone.
  assert.ok(!STAKE.includes('className="sw-change"'), 'the old plain sw-change button no longer exists')
})

test('the first-deposit pool card Change button got the same swap icon before its label', () => {
  assert.ok(POOL.includes('className="pool-change" onClick={() => setOpen(true)}><Icon name="swap" size={16} />{t(\'accounts_change\')}'),
    'PoolRow Change is a secondary ChunkyButton with the swap icon before accounts_change')
})

// The first-deposit card no longer breaks the pool name mid-word on narrow phones: the fee pill sits under the name
// (inside pool-tx), the name wraps by words, and on a very narrow screen the Change button drops to its own line.
test('the fee pill sits under the pool name and the name wraps by words', () => {
  assert.ok(/<b className="pool-name">\{current\.name\}<\/b>\s*\{fee && <span className="pool-fee">/.test(POOL),
    'the fee span is inside pool-tx, right after the name')
  assert.ok(/\.pool-name\s*{[^}]*overflow-wrap:\s*break-word/.test(DARK), 'the name wraps by words, breaking only as a last resort')
  assert.ok(/\.pool-fee\s*{[^}]*align-self:\s*flex-start/.test(DARK), 'the fee pill is left-aligned under the name')
})

test('on narrow phones the Change button drops onto its own full-width line', () => {
  const mq = DARK.match(/@media \(max-width: 360px\)\s*{([^@]*?)}\s*\n\.pool-lead/s)
  assert.ok(mq, 'a max-width: 360px block guards the narrow-phone layout')
  assert.ok(/\.pool-card\s*{\s*flex-wrap:\s*wrap/.test(mq[1]), 'the pool card wraps')
  assert.ok(/\.pool-card \.chunk-btn\.pool-change\s*{[^}]*width:\s*100%/.test(mq[1]), 'Change goes full width on its own line')
})

// canChange (idle or blocked) and switching (the moving set) are read verbatim from the controller, then proven against
// switchState so "Change shows exactly when canChange, never while switching" holds from the chain, not just the markup.
const CAN_CHANGE = "const canChange = sw?.state === 'idle' || sw?.state === 'blocked'"
const SWITCHING = "switching: ['moving', 'ready', 'recovering', 'recovering-wait'].includes(sw?.state)"
const canChange = (s) => s === 'idle' || s === 'blocked'
const switching = (s) => ['moving', 'ready', 'recovering', 'recovering-wait'].includes(s)

test('the controller still derives canChange and switching exactly as frozen here', () => {
  assert.ok(SWITCH.includes(CAN_CHANGE), 'canChange = idle or blocked, verbatim')
  assert.ok(SWITCH.includes(SWITCHING), 'switching = the moving set, verbatim')
})

test('Change shows exactly in idle and blocked, and never while switching', () => {
  const idle = switchState({ st: { balance: 5000, inactiveBalance: 0, retiredBalance: 0 }, goals: [], saved: null }).state
  const blocked = switchState({ st: { balance: 5000, inactiveBalance: 0, retiredBalance: 0 }, goals: [{ status: 'unlocking' }], saved: null }).state
  const moving = switchState({ st: { balance: 0, inactiveBalance: 5000, retiredBalance: 0 }, saved: { to: { address: MINT }, inactiveFrom: 100 }, block: 10 }).state
  // No inactiveFrom on the demo wallet's own stake: it releases at once, so a saved switch reads 'ready'.
  const ready = switchState({ st: { balance: 0, inactiveBalance: 5000, retiredBalance: 0 }, saved: { to: { address: MINT } }, block: 10, demo: true }).state
  assert.equal(idle, 'idle')
  assert.equal(blocked, 'blocked')
  assert.equal(moving, 'moving')
  assert.equal(ready, 'ready')
  // Change is offered in idle and blocked, hidden in moving and ready.
  assert.ok(canChange(idle) && canChange(blocked), 'Change shows in idle and blocked')
  assert.ok(!canChange(moving) && !canChange(ready), 'Change is hidden while a switch is under way')
  // canChange and switching never overlap: when switching is true, Change is never shown.
  for (const s of ['idle', 'blocked', 'moving', 'ready', 'recovering', 'recovering-wait']) {
    assert.ok(!(canChange(s) && switching(s)), `${s}: Change and switching are mutually exclusive`)
  }
})

test('the Change button is left-aligned, auto width, mint text, and the old sw-change rules are removed', () => {
  assert.ok(/\.chunk-btn\.sw-change-btn\s*{[^}]*width:\s*auto/.test(DARK), 'auto width')
  assert.ok(/\.chunk-btn\.sw-change-btn\s*{[^}]*align-self:\s*flex-start/.test(DARK), 'left-aligned in the fact column')
  assert.ok(/\.chunk-btn\.sw-change-btn\s*{[^}]*color:\s*#15896a/i.test(DARK), 'mint text (#15896a)')
  // Nothing else used .sw-change, so both old rules are gone.
  assert.ok(!/(^|[^-])\.sw-change\s*{/.test(DARK), 'the old plain .sw-change rule is removed from theme-dark.css')
  assert.ok(!CHUNKY.includes('.sv-facts .sw-change'), 'the old .sv-facts .sw-change override is removed from chunky.css')
})
