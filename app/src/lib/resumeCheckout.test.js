// Resume checkout + clear Lightning-swap error (2.2.1). The one new error mapping, the Redeem restore / save / clear
// wiring and swap notice, the Home row, and the new strings. Source-level checks where the project has no renderer.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeT } from './i18n.js'
import { classify } from './errors.js'

const SRC = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, SRC), 'utf8')
const REDEEM = read('screens/Redeem.jsx')
const HOME = read('screens/Home.jsx')
const ERRORS = read('lib/errors.js')
const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

// ---- The error mapping, 3 cases ------------------------------------------------------------------------------------
test('INVALID_TRANSACTION + "Cannot create swap" in ctx pay maps to PAY_SWAP_UNAVAILABLE', () => {
  assert.equal(classify({ error: { type: 'INVALID_TRANSACTION', message: 'Cannot create swap' } }, 'pay'), 'PAY_SWAP_UNAVAILABLE')
})
test('INVALID_TRANSACTION with no "swap" in ctx pay falls through to GENERIC', () => {
  assert.equal(classify({ error: { type: 'INVALID_TRANSACTION', message: 'something else failed' } }, 'pay'), 'GENERIC')
})
test('"swap" in ctx deposit is not mapped to the pay key', () => {
  assert.notEqual(classify({ error: { type: 'INVALID_TRANSACTION', message: 'Cannot create swap' } }, 'deposit'), 'PAY_SWAP_UNAVAILABLE')
})
test('the swap rule sits right after PAY_UNKNOWN and the SIM entry exists', () => {
  assert.ok(ERRORS.indexOf("return 'PAY_SWAP_UNAVAILABLE'") > ERRORS.indexOf("return 'PAY_UNKNOWN'"), 'after PAY_UNKNOWN')
  assert.match(ERRORS, /PAY_SWAP_UNAVAILABLE:\s*\{\s*ctx:\s*'pay',\s*type:\s*'INVALID_TRANSACTION',\s*message:\s*'Cannot create swap'\s*\}/)
})

// ---- Redeem: restore, save, clear, notice --------------------------------------------------------------------------
test('Redeem initial order prefers the pay lock, then a stored order', () => {
  // The init reads the pay lock first (wins), else storedOrder; a `restored` flag is kept only for the stored case.
  assert.match(REDEEM, /const l = readPayLock\(goalId\);\s*if \(l\?\.orderId\) return \{ orderId: l\.orderId, orderToken: l\.orderToken \|\| null \};\s*return storedOrder\(goalId, Date\.now\(\), goal\?\.itemId\)/)
  assert.match(REDEEM, /const \[restored, setRestored\] = useState\(\(\) => !readPayLock\(goalId\)\?\.orderId && !!storedOrder\(goalId, Date\.now\(\), goal\?\.itemId\)\)/)
})
test('Redeem saves the order (with the goal itemId) after api.createOrder (real and demo) and never from a bare read', () => {
  assert.match(REDEEM, /const o = await api\.createOrder\(item\.id, email\)\s*\n\s*saveOrder\(goalId, o, Date\.now\(\), goal\.itemId\)/)
  assert.match(REDEEM, /saveOrder\(goalId, demoOrder, Date\.now\(\), goal\.itemId\)/)
})
test('Redeem clears the stored order on pay success, confirmed, duplicate', () => {
  const clears = REDEEM.match(/clearOrder\(/g) || []
  assert.ok(clears.length >= 4, `clearOrder called on every paid path and at expiry (got ${clears.length})`)
  assert.match(REDEEM, /clearOrder\(goal\.id\) \/\/ resume checkout \(2\.2\.1\): paid, drop the stored locked price/)
  assert.match(REDEEM, /clearOrder\(goalId\) \/\/ resume checkout \(2\.2\.1\): paid/)
})
test('Redeem drops the stored order when the price lock runs out', () => {
  assert.match(REDEEM, /if \(config\.redeemMode === 'api' && left === 0 && !unknown\) clearOrder\(goalId\)/)
})
test('Redeem shows rc_back only when the order was restored', () => {
  assert.match(REDEEM, /\{restored && order\?\.invoice && !expired && <div className="rc-back">/)
})
test('Redeem has a PAY_SWAP_UNAVAILABLE notice before the generic branch, info tone, safe nothingSent, both actions', () => {
  const swapAt = REDEEM.indexOf("problem === 'PAY_SWAP_UNAVAILABLE'")
  const genericAt = REDEEM.indexOf('title={t(\'err_GENERIC_title\')}')
  assert.ok(swapAt > 0 && swapAt < genericAt, 'the swap branch is before the generic branch')
  assert.match(REDEEM, /err_PAY_SWAP_UNAVAILABLE_title/)
  // instant wording on a 'instant' goal, saved wording otherwise
  assert.match(REDEEM, /goal\?\.kind === 'instant' \? 'err_PAY_SWAP_UNAVAILABLE_sub' : 'err_PAY_SWAP_UNAVAILABLE_sub_saved'/)
  assert.match(REDEEM, /safe=\{t\('safe_nothingSent'\)\}/)
  // Try again clears only the problem (order and lock stay); Copy details copies the last log as the generic notice does.
  assert.match(REDEEM, /label: t\('err_GENERIC_action'\), onClick: \(\) => setProblem\(null\)/)
  assert.match(REDEEM, /err_GENERIC_action2.*navigator\.clipboard\?\.writeText\(lastLogText\(\)\)/)
})

// ---- The payment path is byte-unchanged apart from the order choice / save / clear ---------------------------------
test('the money-moving payment calls survive verbatim (getItNow guard expressions)', () => {
  for (const expr of [
    'const res = await payInvoice(toPay)',
    "updateGoal(address, goal.id, { status: 'redeemed', payment: { ...res, orderId: order?.orderId || null, orderToken: order?.orderToken || null, at: new Date().toISOString() } })",
    'onClick={pay}',
    'disabled={busy || !parsed || locked || (check && !check.ok) || gate.paused || refreshing}',
    'onClick={() => { setOrder(null); setLeft(null) }}',
  ]) assert.ok(REDEEM.includes(expr), `missing verbatim: ${expr}`)
})

// ---- Home row ------------------------------------------------------------------------------------------------------
test('Home ResumeRow reads the soonest order, skips a pay-locked goal, hides at expiry, opens Redeem', () => {
  assert.match(HOME, /const found = soonestOrder\(Date\.now\(\), \{ hasPayLock: payLockFor, itemIdOf: \(id\) => getGoal\(address, id\)\?\.itemId \}\)/)
  assert.match(HOME, /if \(!found \|\| !goal \|\| left <= 0\) return null/)
  assert.match(HOME, /onClick=\{\(\) => go\('redeem', \{ goalId: goal\.id \}\)\}/)
  // rendered above the goals block and on the empty Home
  const hubAt = HOME.indexOf('{live.length > 0 && <Goals')
  const resumeBeforeGoals = HOME.lastIndexOf('<ResumeRow />', hubAt)
  assert.ok(resumeBeforeGoals > 0 && resumeBeforeGoals < hubAt, 'ResumeRow sits above the goals block')
  assert.equal((HOME.match(/<ResumeRow \/>/g) || []).length, 2, 'rendered on the hub and the empty Home')
})

// ---- Strings -------------------------------------------------------------------------------------------------------
test('every new 2.2.1 string is in en, fr and es, same placeholders, no em dash, no "!"', () => {
  const KEYS = ['err_PAY_SWAP_UNAVAILABLE_title', 'err_PAY_SWAP_UNAVAILABLE_sub', 'err_PAY_SWAP_UNAVAILABLE_sub_saved', 'rc_row', 'rc_row_sub', 'rc_back']
  for (const k of KEYS) {
    const en = T.en(k)
    assert.ok(en && en !== k, `en missing ${k}`)
    const p = ph(en)
    for (const l of ['en', 'fr', 'es']) {
      const v = T[l](k)
      assert.ok(v && v !== k, `${l} missing ${k}`)
      assert.deepEqual(ph(v), p, `${k} ${l} placeholders`)
      assert.ok(!v.includes('—'), `${k} ${l} em dash`)
      assert.ok(!v.replace(/Dibs!/g, '').includes('!'), `${k} ${l} "!"`)
    }
  }
  assert.deepEqual(ph(T.en('rc_row')), ['brand', 'value'])
  assert.deepEqual(ph(T.en('rc_row_sub')), ['time'])
})
