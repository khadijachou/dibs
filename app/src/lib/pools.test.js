// The checked pools (lib/pools.js): the fixed list, validation of the live list, fee and schedule formatting, and the
// stored choice / known pool. Pure functions, plus the small localStorage-backed helpers tested against a fake window.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { makeT } from './i18n.js'
import {
  CHECKED, DEFAULT_POOL, sameAddress, isChecked, checkedPool, validAddress, validLogo, poolStatuses, poolRowDisplay, feeText, feePhrase, hoursPhrase,
  getChoice, setChoice, rememberPool, knownPool, currentPool,
} from './pools.js'

// A translator stub for feePhrase tests: the keys it reads, filled from the real en strings.
const tStub = (k, v) => (k === 'pool_fee_zero' ? '0% fee today, it may change' : k === 'pool_fee' ? `${v.fee} fee` : k)

const GARUDA = 'NQ15 HNAH YRVH DFVM YHAG BSXG 0QHK KA0Q XDR7'
const SIAM = 'NQ38 VK34 DRBL S3CN M9KM 8UJN 9JY2 2KFN VQQH'
const RITVARS = 'NQ08 LMAK 00XK YYN9 CDXV ADVG CL0U HUBM J670'
const CAFE = 'NQ83 4MVH 53Q4 AL3B Q097 55GJ LUQ3 GSF0 85B7' // NimiqCafe Staking, added after Ritvars
const MARKETING = 'NQ08 RS08 LTKL 62QL B954 S9YP 0G3R XVKM RU2Y' // Nimiq Marketing Pool, 0% fee, added after NimiqCafe
const OUTSIDE = 'NQ77 ZZZZ YYYY XXXX WWWW VVVV UUUU TTTT SSSS'

// A fake localStorage on global.window, reset before each storage test.
function fakeWindow() {
  const m = new Map()
  global.window = { localStorage: {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  } }
  return m
}

// A valid entry from the service for a checked pool.
const entry = (address, over = {}) => ({
  address, name: checkedPool(address)?.name || 'Other', fee: 0.05, payoutType: 'restake', payoutSchedule: 'Every 12 hours',
  isListed: true, score: { dataStatus: 'current' }, logo: 'data:image/png;base64,AAAA', ...over,
})

test('the checked pools are in the fixed order, Garuda first and the default, NimiqCafe then Nimiq Marketing last', () => {
  assert.equal(CHECKED.length, 7)
  assert.deepEqual(CHECKED.map((p) => p.name), ['Garuda Pool', 'Mint Pool', 'Siam Pool', 'nim.re Staking Pool', 'Ritvars Staking', 'NimiqCafe Staking', 'Nimiq Marketing Pool'])
  assert.ok(sameAddress(DEFAULT_POOL, GARUDA))
  assert.ok(sameAddress(CHECKED[5].address, CAFE))
  assert.equal(CHECKED[5].hours, null) // "Every 1 minute" carries no whole-hour cadence
  assert.ok(sameAddress(CHECKED[6].address, MARKETING))
  assert.equal(CHECKED[6].hours, 1) // the hourly cron "0 * * * *" reads as every 1 hour
})

test('sameAddress ignores spaces and case; empty never matches', () => {
  assert.ok(sameAddress(GARUDA, GARUDA.replace(/\s/g, '').toLowerCase()))
  assert.ok(!sameAddress('', ''))
  assert.ok(!sameAddress(GARUDA, SIAM))
})

test('isChecked and checkedPool recognise the checked pools, reject anything else', () => {
  assert.ok(isChecked(SIAM))
  assert.ok(isChecked(CAFE))
  assert.ok(isChecked(MARKETING))
  assert.ok(isChecked(GARUDA.replace(/\s/g, '')))
  assert.ok(!isChecked(OUTSIDE))
  assert.equal(checkedPool(SIAM).name, 'Siam Pool')
  assert.equal(checkedPool(CAFE).name, 'NimiqCafe Staking')
  assert.equal(checkedPool(MARKETING).name, 'Nimiq Marketing Pool')
  assert.equal(checkedPool(OUTSIDE), null)
})

test('validAddress accepts a real Nimiq address, rejects the demo placeholder and junk', () => {
  assert.ok(validAddress(OUTSIDE))
  assert.ok(validAddress(GARUDA))
  assert.ok(!validAddress('NQ00 DEMO VALIDATOR'))
  assert.ok(!validAddress(''))
  assert.ok(!validAddress(null))
})

test('validLogo accepts the allowed base64 image data URLs under 400k, rejects the rest', () => {
  assert.ok(validLogo('data:image/webp;base64,AAAA'))
  assert.ok(validLogo('data:image/svg+xml;base64,AAAA'))
  assert.ok(validLogo('data:image/png;base64,AAAA'))
  assert.ok(validLogo('data:image/jpeg;base64,AAAA'))
  assert.ok(validLogo('data:image/png;base64,' + 'A'.repeat(295000))) // ~295k: Nimiq Marketing Pool's real PNG is now drawn
  assert.ok(!validLogo('https://example.com/logo.png'))
  assert.ok(!validLogo('data:image/gif;base64,AAAA'))
  assert.ok(!validLogo('data:image/svg+xml,<svg>')) // not base64
  assert.ok(!validLogo('data:image/png;base64,' + 'A'.repeat(400001))) // too big (>= 400,000 chars)
  assert.ok(!validLogo(null))
})

test('feeText formats per language; null gives nothing', () => {
  assert.equal(feeText(0.05, 'en'), '5%')
  assert.equal(feeText(0.0333, 'en'), '3.33%')
  assert.equal(feeText(0.0333, 'fr'), '3,33 %') // no-break space before the sign
  assert.equal(feeText(0.03, 'es'), '3%')
  assert.equal(feeText(null, 'en'), '')
  assert.equal(feeText(undefined, 'en'), '')
})

// poolStatuses (2.1.8): the checked pools in order, each with a live status. Replaces pickable.
const by = (list, addr) => poolStatuses(list).find((p) => sameAddress(p.address, addr))

test('poolStatuses returns all checked pools (Garuda first, NimiqCafe last) in the fixed order', () => {
  const got = poolStatuses(CHECKED.map((p) => entry(p.address)))
  assert.deepEqual(got.map((p) => p.name), CHECKED.map((p) => p.name))
  assert.deepEqual(got.map((p) => p.address), CHECKED.map((p) => p.address))
})

test('NimiqCafe is active when listed and restaking, off when the service says not restaking', () => {
  const ok = by([entry(CAFE)], CAFE)
  assert.equal(ok.status, 'active')
  assert.equal(ok.pickable, true)
  assert.equal(ok.hours, 12) // the entry() helper carries "Every 12 hours"; a real "Every 1 minute" would leave hours null
  const off = by([entry(CAFE, { payoutType: 'direct' })], CAFE)
  assert.deepEqual([off.status, off.reason, off.pickable], ['off', 'notrestake', false])
  const unlisted = by([entry(CAFE, { isListed: false })], CAFE)
  assert.deepEqual([unlisted.status, unlisted.reason], ['off', 'unlisted'])
})

test('a per-minute schedule leaves NimiqCafe hours null, so the picker shows no payout line', () => {
  const cafe = by([entry(CAFE, { payoutSchedule: 'Every 1 minute' })], CAFE)
  assert.equal(cafe.status, 'active')
  assert.equal(cafe.hours, null) // no whole-hour number in the schedule, and the baked fallback is null too
})

test('Nimiq Marketing Pool is active when listed and restaking, off when the service says not restaking or unlisted', () => {
  const ok = by([entry(MARKETING, { fee: 0 })], MARKETING)
  assert.equal(ok.status, 'active')
  assert.equal(ok.pickable, true)
  assert.equal(ok.fee, 0) // a live 0% fee is kept (saneFee allows 0), so the UI can show the "it may change" note
  const notRestake = by([entry(MARKETING, { payoutType: 'direct' })], MARKETING)
  assert.deepEqual([notRestake.status, notRestake.reason, notRestake.pickable], ['off', 'notrestake', false])
  const unlisted = by([entry(MARKETING, { isListed: false })], MARKETING)
  assert.deepEqual([unlisted.status, unlisted.reason], ['off', 'unlisted'])
})

test('the hourly cron "0 * * * *" reads as every 1 hour; Nimiq Marketing keeps hours 1', () => {
  const mk = by([entry(MARKETING, { fee: 0, payoutSchedule: '0 * * * *' })], MARKETING)
  assert.equal(mk.hours, 1) // parsed from the cron, same as the baked fallback
  // A schedule with no number and no hourly cron still falls back to the baked hours.
  assert.equal(by([entry(MARKETING, { fee: 0, payoutSchedule: 'weird' })], MARKETING).hours, 1)
})

test('feePhrase: a 0% fee shows the "it may change" note, a real fee shows "{fee} fee", unknown shows nothing', () => {
  assert.equal(feePhrase(tStub, 'en', 0), '0% fee today, it may change')
  assert.equal(feePhrase(tStub, 'en', 0.03), '3% fee')
  assert.equal(feePhrase(tStub, 'en', null), '')
  assert.equal(feePhrase(tStub, 'en', undefined), '')
})

test('hoursPhrase reads the singular for 1 hour and the plural for 3 and 12, in en, fr and es', () => {
  const want = {
    pool_pays: {
      en: { 1: 'pays every hour', 3: 'pays every 3 hours', 12: 'pays every 12 hours' },
      fr: { 1: 'verse toutes les heures', 3: 'verse toutes les 3 heures', 12: 'verse toutes les 12 heures' },
      es: { 1: 'paga cada hora', 3: 'paga cada 3 horas', 12: 'paga cada 12 horas' },
    },
    pool_pays_hours: {
      en: { 1: 'Every hour', 3: 'Pays every 3 hours', 12: 'Pays every 12 hours' },
      fr: { 1: 'Toutes les heures', 3: 'Verse toutes les 3 heures', 12: 'Verse toutes les 12 heures' },
      es: { 1: 'Cada hora', 3: 'Paga cada 3 horas', 12: 'Paga cada 12 horas' },
    },
  }
  for (const base of ['pool_pays', 'pool_pays_hours']) {
    for (const l of ['en', 'fr', 'es']) {
      const t = makeT(l)
      for (const h of [1, 3, 12]) assert.equal(hoursPhrase(t, base, h), want[base][l][h], `${base} ${l} ${h}`)
    }
  }
})

test('hoursPhrase keeps the {fee} in sw_pool_line and uses the singular hours part for 1 hour, in en, fr and es', () => {
  const onePrefix = { en: 'Every hour', fr: 'Toutes les heures', es: 'Cada hora' }
  for (const l of ['en', 'fr', 'es']) {
    const t = makeT(l)
    const fee = feePhrase(t, l, 0.03)
    const r1 = hoursPhrase(t, 'sw_pool_line', 1, { fee })
    assert.ok(r1.startsWith(onePrefix[l]), `${l} 1h starts with the singular hours`)
    assert.ok(r1.endsWith(fee), `${l} 1h keeps the fee`)
    assert.ok(!/\d/.test(r1.slice(0, r1.indexOf(fee))), `${l} 1h hours part has no number`)
    const r3 = hoursPhrase(t, 'sw_pool_line', 3, { fee })
    assert.ok(/\b3\b/.test(r3.slice(0, r3.indexOf(fee))), `${l} 3h hours part shows 3`)
    assert.ok(r3.endsWith(fee), `${l} 3h keeps the fee`)
  }
})

test('pool_fee_zero exists in en, fr and es, names 0%, with no em dash or "!"', () => {
  for (const l of ['en', 'fr', 'es']) {
    const s = makeT(l)('pool_fee_zero')
    assert.ok(s && s !== 'pool_fee_zero', `pool_fee_zero ${l} exists`)
    assert.ok(s.includes('0'), `pool_fee_zero ${l} names 0%`)
    assert.ok(!s.includes('—') && !s.includes('!'), `pool_fee_zero ${l} no em dash / "!"`)
  }
  // The real translator drives feePhrase end to end for a 0% pool.
  assert.equal(feePhrase(makeT('en'), 'en', 0), '0% fee today, it may change')
})

test('a listed, restaking pool is active and pickable, with its fee and hours', () => {
  const siam = by([entry(SIAM, { fee: 0.03, payoutSchedule: 'Every 3 hours' })], SIAM)
  assert.equal(siam.status, 'active')
  assert.equal(siam.pickable, true)
  assert.equal(siam.fee, 0.03)
  assert.equal(siam.hours, 3)
})

test('a stale score no longer drops a pool: it stays active (the 2.1.8 fix)', () => {
  const siam = by([entry(SIAM, { score: { dataStatus: 'stale' } })], SIAM)
  assert.equal(siam.status, 'active')
  assert.equal(siam.pickable, true)
})

test('unlisted, not-restaking or inactive pools are off and not pickable, with a reason', () => {
  const off = by([entry(SIAM, { isListed: false })], SIAM)
  assert.deepEqual([off.status, off.reason, off.pickable], ['off', 'unlisted', false])
  assert.equal(by([entry(SIAM, { payoutType: 'direct' })], SIAM).reason, 'notrestake')
  assert.equal(by([entry(SIAM, { inactive: true })], SIAM).reason, 'inactive')
  assert.equal(by([entry(SIAM, { jailedFrom: 123 })], SIAM).reason, 'inactive')
  assert.equal(by([entry(SIAM, { status: 'retired' })], SIAM).reason, 'inactive')
})

test('a pool missing from the reply is unknown and still pickable', () => {
  const siam = by([entry(GARUDA)], SIAM) // only Garuda answered
  assert.equal(siam.status, 'unknown')
  assert.equal(siam.pickable, true)
  assert.equal(siam.fee, null)
})

test('a non-array (service down) makes every pool unknown and pickable', () => {
  for (const bad of [null, undefined, 'x', 42]) {
    const got = poolStatuses(bad)
    assert.equal(got.length, CHECKED.length)
    assert.ok(got.every((p) => p.status === 'unknown' && p.pickable === true))
  }
})

test('poolStatuses ignores an address outside the checked list', () => {
  const got = poolStatuses([entry(GARUDA), entry(OUTSIDE)])
  assert.equal(got.length, CHECKED.length)
  assert.ok(!got.some((p) => sameAddress(p.address, OUTSIDE)))
})

test('the default pool (Garuda) is always present and first, from baked data when the service drops it', () => {
  const got = poolStatuses([entry(SIAM)]) // service did not list Garuda
  assert.ok(sameAddress(got[0].address, GARUDA))
  const garuda = got.find((p) => sameAddress(p.address, GARUDA))
  assert.equal(garuda.status, 'unknown')
  assert.equal(garuda.hours, 12) // from baked data
  assert.equal(garuda.fee, null)
})

test('poolStatuses parses hours, trims and caps the name, nulls a bad logo, keeps a bad fee as unknown', () => {
  const g = by([entry(GARUDA, { name: '  ' + 'x'.repeat(60), payoutSchedule: 'weird', logo: 'nope', fee: '0.05' })], GARUDA)
  assert.equal(g.name.length, 40)
  assert.equal(g.hours, 12) // schedule had no number: falls back to the baked 12 h
  assert.equal(g.logo, null)
  assert.equal(g.fee, null) // a non-number fee is unknown
  assert.equal(g.status, 'active') // a cosmetic fee issue never makes a pool off
})

test('a fee out of the sane 0 to 0.5 range becomes null but the pool stays active', () => {
  const siam = by([entry(SIAM, { fee: 0.9 })], SIAM)
  assert.equal(siam.fee, null)
  assert.equal(siam.status, 'active')
})

test('poolStatuses falls back to the baked name when the service name is empty', () => {
  assert.equal(by([entry(SIAM, { name: '   ' })], SIAM).name, 'Siam Pool')
})

test('poolRowDisplay greys the dot and drops the payout line only for a confirmed off pool', () => {
  // The off row: a grey dot and the "not earning" line.
  assert.deepEqual(poolRowDisplay('off'), { off: true, line: 'off' })
  // The unknown row keeps the green dot and the payout line; so do active and no status.
  assert.deepEqual(poolRowDisplay('unknown'), { off: false, line: 'normal' })
  assert.deepEqual(poolRowDisplay('active'), { off: false, line: 'normal' })
  assert.deepEqual(poolRowDisplay(null), { off: false, line: 'normal' })
})

test('getChoice returns the default when nothing is stored', () => {
  fakeWindow()
  assert.ok(sameAddress(getChoice(), DEFAULT_POOL))
})

test('setChoice stores only a checked address; getChoice re-validates untrusted storage', () => {
  const m = fakeWindow()
  assert.ok(setChoice(SIAM))
  assert.ok(sameAddress(getChoice(), SIAM))
  assert.ok(!setChoice(OUTSIDE)) // refused
  assert.ok(sameAddress(getChoice(), SIAM))
  m.set('dibs.poolChoice', OUTSIDE) // tampered storage
  assert.ok(sameAddress(getChoice(), DEFAULT_POOL)) // falls back to the default
})

test('rememberPool stores any valid address, refuses the demo placeholder; currentPool prefers it', () => {
  const m = fakeWindow()
  rememberPool('NQ00 DEMO VALIDATOR')
  assert.equal(knownPool(), null)
  rememberPool(OUTSIDE) // a user may stake elsewhere outside Dibs
  assert.equal(knownPool(), OUTSIDE)
  assert.ok(sameAddress(currentPool(), OUTSIDE)) // the known pool wins over the choice
  m.delete('dibs.pool')
  setChoice(SIAM)
  assert.ok(sameAddress(currentPool(), SIAM)) // then the choice, else the default
})
