// Dibs 2.1 "Get it now" guard. Instant buy reuses the existing payment path: the money-moving code is frozen, and the
// saving-goal handlers on Redeem and Done survive the feature verbatim. This test proves it on purpose, so a later edit
// to the payment path cannot slip in under the feature. Base: main (the branch point, Dibs 2.0.2).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { makeT } from './i18n.js'

const SRC = new URL('../', import.meta.url) // app/src/
const ROOT = new URL('../../', SRC).pathname // repo root (app/..)
const read = (f) => readFileSync(new URL(f, SRC), 'utf8')
const BASE = 'main'

// The frozen files: deposit, stake, unstake, unlock, release, switch-pool, keep-in-wallet, price maths, earned maths,
// the Lightning invoice check (amount tolerance), payLightningInvoice, order polling, and gift sealing / sending. Each
// must be byte-identical to main; the orders server (money and invoices) does not change either.
const FROZEN = [
  'app/src/lib/deposit.js', 'app/src/lib/nimiq.js', 'app/src/lib/unlock.js', 'app/src/lib/unlockFlow.js',
  'app/src/lib/release.js', 'app/src/lib/switchFlow.js', 'app/src/lib/poolSwitch.js', 'app/src/lib/keepPick.js',
  'app/src/lib/stakeGap.js', 'app/src/lib/price.js', 'app/src/lib/earned.js', 'app/src/lib/invoice.js',
  'app/src/lib/orderWait.js', 'app/src/lib/gifts.js', 'app/src/lib/giftBox.js',
]
// The server stays frozen too, except the reviewed 2.1.14 fix: a product the shop reports out of stock, or cannot be
// priced, now reads as "sold out for now" (greyed, never buyable) instead of hidden. It touches only the price
// classification (server/src/prices.js and its test), never the money or invoice path (index.js, bitrefill.js, mcp.js).
const SERVER_EXCEPT = ["':(exclude)server/src/prices.js'", "':(exclude)server/src/prices.test.js'"]

test('the frozen money files are byte-identical to main', () => {
  const out = execSync(`git -C ${ROOT} diff --name-only ${BASE} -- ${FROZEN.join(' ')} server ${SERVER_EXCEPT.join(' ')}`, { encoding: 'utf8' })
  const changed = out.split('\n').map((s) => s.trim()).filter(Boolean)
  assert.deepEqual(changed, [], `frozen files changed: ${changed.join(', ')}`)
})

// The saving-goal handlers on Redeem and Done must appear verbatim: the instant branch is additive, it never rewrites
// an existing onClick / disabled / save expression.
const REDEEM = read('screens/Redeem.jsx')
const DONE = read('screens/Done.jsx')

const EXPECT = [
  // Redeem: the three bottom-bar buttons (continue, retry on expiry, pay) and the Change card onClick.
  [REDEEM, 'disabled={busy || emailBad || gate.paused || refreshing}'],
  [REDEEM, 'onClick={getInvoice}'],
  [REDEEM, 'disabled={busy || !parsed || locked || (check && !check.ok) || gate.paused || refreshing}'],
  [REDEEM, 'onClick={pay}'],
  [REDEEM, 'onClick={() => { setOrder(null); setLeft(null) }}'],
  [REDEEM, "onClick={() => go('catalog', { changeFor: goal.id })}"],
  // Redeem: the money save on a successful payment (unchanged; instant reuses it).
  [REDEEM, "updateGoal(address, goal.id, { status: 'redeemed', payment: { ...res, orderId: order?.orderId || null, orderToken: order?.orderToken || null, at: new Date().toISOString() } })"],
  [REDEEM, 'const res = await payInvoice(toPay)'],
  // Done: the fixed bar (Home, Start a new goal) and the redemption save on poll.
  [DONE, "onClick={() => reset('home')}"],
  [DONE, "onClick={() => reset('catalog')}"],
  [DONE, 'if (g) updateGoal(address, goalId, { payment: { ...g.payment, redemption: r } })'],
]

test('every saving-goal onClick / disabled / save expression survives verbatim on Redeem and Done', () => {
  for (const [src, expr] of EXPECT) assert.ok(src.includes(expr), `missing verbatim: ${expr}`)
})

// The gift code never reaches a toast or a log. No toast( or console. call on Redeem or Done names a code value.
test('no toast or console call on Redeem or Done carries a code value', () => {
  const CODE = /\b(code|pin|copyValue|red|link|redemption)\b/
  for (const [name, src] of [['Redeem', REDEEM], ['Done', DONE]]) {
    for (const line of src.split('\n')) {
      if (/\bconsole\./.test(line)) assert.ok(!CODE.test(line), `${name}: console call names a code value: ${line.trim()}`)
      const m = line.match(/\btoast\(([^)]*)\)/)
      if (m) assert.ok(!CODE.test(m[1]), `${name}: toast names a code value: ${line.trim()}`)
    }
  }
})

// The new strings exist in all three languages, with no em dash and no "!".
test('the instant strings are in en, fr and es with no em dash or "!"', () => {
  const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
  const KEYS = ['gin_cta', 'gin_cta_sub', 'gin_instant', 'gin_note', 'gin_when', 'gin_today', 'gin_later',
    'gin_warn_title', 'gin_warn_body', 'gin_warn_keep', 'gin_warn_use', 'gin_story', 'gin_strip_now',
    'gin_send', 'gin_send_sub', 'gin_nudge', 'gin_nudge_cta', 'gin_nudge_x', 'hist_bought_now', 'faq_now_q', 'faq_now_a']
  for (const k of KEYS) for (const l of ['en', 'fr', 'es']) {
    const v = T[l](k)
    assert.ok(v && v !== k, `${l} missing ${k}`)
    assert.ok(!v.includes('—'), `${l} ${k} em dash`)
    assert.ok(!v.includes('!'), `${l} ${k} "!"`)
  }
})
