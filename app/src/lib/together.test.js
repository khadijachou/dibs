// Together, part 2 (v2.2.2): the chip-in thanks rules, the received-thanks store, and the together-moment contributor
// maths (spec section 6). Pure and storage only; the send and the sheets are wired in components/Together.jsx.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

function fakeStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }
}
beforeEach(() => { globalThis.localStorage = fakeStorage() })

const {
  isThanked, markThanked, isThxHidden, markThxHidden, togetherShown, markTogetherShown,
  thanksResult, storeThanks, getThanks, markThanksMomentShown,
  contributorIds, chipHashFor, liveContributors, firstUnthanked, joinNames,
} = await import('./together.js')
const { addDeposit } = await import('./goals.js')
const { DICTS } = await import('./i18n.js')

const t = (k, v = {}) => { // a tiny i18n stand-in for joinNames, enough to read the shape
  if (k === 'tg_join2') return `${v.a} and ${v.b}`
  if (k === 'tg_join3') return `${v.a}, ${v.b} and ${v.c}`
  if (k === 'tg_joinN') return `${v.a}, ${v.b} and ${v.n} others`
  return ''
}
const H = (n) => String(n).padStart(2, '0').repeat(32) // a 64-hex hash from a small number
const TID = (n) => n.toString(16).padStart(16, '0') // a 16-hex thanks id
const dep = (from, hash) => ({ id: `d-${from}-${hash}`, nim: 1000, tx: 't', at: new Date().toISOString(), ...(from ? { from } : {}), ...(hash ? { chipHash: hash } : {}) })
const goalWith = (...deps) => ({ id: 'g1', status: 'saving', targetNim: 5000, deposits: deps })

// ---- strings (spec section 5): every tg_ key in en, fr and es, with the same placeholders and no stray "!" ----------
test('every tg_ string is defined in en, fr and es with matching placeholders', () => {
  const KEYS = ['tg_say', 'tg_sent', 'tg_title', 'tg_sheet_sub', 'tg_q1', 'tg_q2', 'tg_q3', 'tg_send', 'tg_err',
    'tg_moment', 'tg_hist', 'tg_hist_for', 'tg_hist_tag', 'tg_over', 'tg_ready', 'tg_ready_sub', 'tg_join2', 'tg_join3', 'tg_joinN']
  const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
  const ALLOW_BANG = new Set(['tg_q1', 'tg_q2', 'tg_q3']) // the approved quick chips keep their "!"
  for (const k of KEYS) {
    const en = DICTS.en[k], fr = DICTS.fr[k], es = DICTS.es[k]
    assert.ok(en && fr && es, `${k} missing in a language`)
    assert.deepEqual(ph(fr), ph(en), `${k} fr placeholders`)
    assert.deepEqual(ph(es), ph(en), `${k} es placeholders`)
    for (const [l, v] of [['en', en], ['fr', fr], ['es', es]]) {
      assert.ok(!v.includes('—'), `${k} ${l} has an em dash`)
      if (!ALLOW_BANG.has(k)) assert.ok(!v.replace(/Dibs!/g, '').includes('!'), `${k} ${l} has a stray "!"`)
    }
  }
})

// ---- owner sets --------------------------------------------------------------------------------------------------
test('thanked and hidden sets are independent and idempotent', () => {
  assert.equal(isThanked(H(1)), false)
  markThanked(H(1)); markThanked(H(1))
  assert.equal(isThanked(H(1)), true)
  assert.equal(isThxHidden(H(1)), false)
  markThxHidden(H(2))
  assert.equal(isThxHidden(H(2)), true)
  assert.equal(isThanked(H(2)), false)
})

test('togetherShown records a goal once', () => {
  assert.equal(togetherShown('g1'), false)
  markTogetherShown('g1'); markTogetherShown('g1')
  assert.equal(togetherShown('g1'), true)
  assert.equal(togetherShown('g2'), false)
})

// ---- the send outcome (spec section 1): 200/409 sent, 403/404 hidden, else retry --------------------------------
test('thanksResult: 200 and 409 are sent, 403 and 404 hide, the rest retry', () => {
  for (const s of [undefined, null, 200, 204, 409]) assert.equal(thanksResult(s), 'sent', `status ${s}`)
  for (const s of [403, 404]) assert.equal(thanksResult(s), 'hidden', `status ${s}`)
  for (const s of [0, 400, 429, 500]) assert.equal(thanksResult(s), 'retry', `status ${s}`)
})

// ---- the friend's received-thanks store (spec section 3) --------------------------------------------------------
test('storeThanks dedupes by id, returns only the new ones, caps at 100', () => {
  const a = { id: TID(1), ownerId: 'o1', brandKey: 'steam', message: 'ty', at: '2027-01-01T00:00:00Z' }
  const b = { id: TID(2), ownerId: 'o2', brandKey: 'xbox', message: '', at: '2027-01-02T00:00:00Z' }
  const fresh1 = storeThanks([a, b])
  assert.deepEqual(fresh1.map((e) => e.id), [TID(1), TID(2)])
  assert.equal(getThanks().length, 2)
  // a second sync with one repeat and one new: only the new one comes back, no duplicate stored (shown once)
  const c = { id: TID(3), ownerId: 'o3', brandKey: 'spotify', message: 'thx', at: '2027-01-03T00:00:00Z' }
  const fresh2 = storeThanks([a, c])
  assert.deepEqual(fresh2.map((e) => e.id), [TID(3)])
  assert.equal(getThanks().length, 3)
  // a bad id is skipped
  assert.deepEqual(storeThanks([{ id: 'nope', ownerId: 'x' }]), [])
  // the cap holds at 100
  const many = Array.from({ length: 120 }, (_, i) => ({ id: TID(i + 10), ownerId: 'o', brandKey: 'b', message: '', at: '2027-01-04T00:00:00Z' }))
  storeThanks(many)
  assert.equal(getThanks().length, 100)
})

test('markThanksMomentShown flips shown on the stored notice, once', () => {
  const a = { id: TID(1), ownerId: 'o1', brandKey: 'steam', message: '', at: '2027-01-01T00:00:00Z' }
  storeThanks([a])
  assert.equal(getThanks()[0].shown, false)
  markThanksMomentShown(TID(1)); markThanksMomentShown(TID(1))
  assert.equal(getThanks().find((e) => e.id === TID(1)).shown, true)
})

// ---- contributors (spec section 2) -----------------------------------------------------------------------------
test('contributorIds keeps first-deposit order and lists each friend once', () => {
  const g = goalWith(dep('a', H(1)), dep(null), dep('b', H(2)), dep('a', H(3)))
  assert.deepEqual(contributorIds(g), ['a', 'b'])
  assert.deepEqual(contributorIds({ deposits: [] }), [])
})

test('chipHashFor returns the first chip-in hash from a friend, or null', () => {
  const g = goalWith(dep('a', H(1)), dep('a', H(3)), dep('b', null))
  assert.equal(chipHashFor(g, 'a'), H(1))
  assert.equal(chipHashFor(g, 'b'), null)
  assert.equal(chipHashFor(g, 'c'), null)
})

test('liveContributors leaves out a removed friend (no friendInfo)', () => {
  const g = goalWith(dep('a', H(1)), dep('b', H(2)), dep('c', H(3)))
  const info = (id) => (id === 'b' ? null : { name: id.toUpperCase() }) // b was removed
  const live = liveContributors(g, { info })
  assert.deepEqual(live.map((c) => c.id), ['a', 'c'])
  assert.deepEqual(live.map((c) => c.name), ['A', 'C'])
})

test('firstUnthanked skips thanked and hidden, and is null when all are covered', () => {
  const g = goalWith(dep('a', H(1)), dep('b', H(2)), dep('c', H(3)))
  const info = () => ({ name: 'n' })
  // nobody thanked yet -> the first contributor
  assert.equal(firstUnthanked(g, { info, thanked: () => false, hidden: () => false })?.id, 'a')
  // a thanked, b hidden -> c
  assert.equal(firstUnthanked(g, { info, thanked: (h) => h === H(1), hidden: (h) => h === H(2) })?.id, 'c')
  // all thanked -> the Say thanks button is hidden
  assert.equal(firstUnthanked(g, { info, thanked: () => true, hidden: () => false }), null)
})

test('joinNames reads for 1, 2, 3 and 5 contributors', () => {
  assert.equal(joinNames(t, ['A']), 'A')
  assert.equal(joinNames(t, ['A', 'B']), 'A and B')
  assert.equal(joinNames(t, ['A', 'B', 'C']), 'A, B and C')
  assert.equal(joinNames(t, ['A', 'B', 'C', 'D', 'E']), 'A, B and 3 others')
})

// ---- the deposit keeps its chip-in hash (spec section 6 / the deposit-flow diff) --------------------------------
test('addDeposit stores chipHash when given, omits it otherwise', () => {
  localStorage.setItem('dibs.goals', JSON.stringify([{ id: 'g1', status: 'saving', targetNim: 5000, deposits: [] }]))
  addDeposit('NQ', 'g1', { nim: 1000, tx: 't1', from: 'a', chipHash: H(9) })
  addDeposit('NQ', 'g1', { nim: 2000, tx: 't2' })
  const ds = JSON.parse(localStorage.getItem('dibs.goals'))[0].deposits
  assert.equal(ds[0].chipHash, H(9))
  assert.equal(ds[0].from, 'a')
  assert.equal('chipHash' in ds[1], false)
})
