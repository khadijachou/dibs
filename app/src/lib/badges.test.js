import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}

const { BADGES, GROUPS, check, evaluate, getBadges, setShared, CYCLE3_END, badgeCounts, isMonthBadge, monthBadgeId } = await import('./badges.js')

const DAY = 864e5
const NOW = Date.parse('2026-11-10T12:00:00Z')
const AFTER = Date.parse('2026-12-01T00:00:00Z')
const iso = (ms) => new Date(ms).toISOString()
let n = 0
const goal = (over = {}) => ({
  id: `g${++n}`, itemId: 'steam-20', itemName: 'Steam gift card', itemDetail: '20 USD', brandKey: 'steam', targetNim: 1000,
  createdAt: iso(NOW - 10 * DAY), deadline: iso(NOW + 60 * DAY), deposits: [], unlockSteps: [], status: 'saving', payment: null, ...over,
})
const dep = (nim, at, extra = {}) => ({ nim, at: iso(at), tx: 'tx' + nim, ...extra })
const ids = (r) => r.map((x) => x.id).sort()
const has = (args, id) => evaluate({ now: AFTER, ...args }).some((x) => x.id === id)

beforeEach(() => store.clear())

test('28 badges, all ids unique', () => {
  assert.equal(BADGES.length, 28)
  assert.equal(new Set(BADGES.map((b) => b.id)).size, 28)
})

// v1.3.0: the two Insights badges sit in the On the way group, right after rebalancer.
test('best_week and weeks8 follow rebalancer in the On the way group', () => {
  const way = BADGES.filter((b) => b.group === 'way').map((b) => b.id)
  assert.equal(way[way.indexOf('rebalancer') + 1], 'best_week')
  assert.equal(way[way.indexOf('rebalancer') + 2], 'weeks8')
})

test('the Quests group sits before Special, with its three badges', () => {
  assert.deepEqual(GROUPS, ['way', 'set', 'grow', 'quest', 'monthly', 'special'])
  assert.deepEqual(BADGES.filter((b) => b.group === 'quest').map((b) => b.id), ['dayone', 'days7', 'quests50'])
})

// Dibs 2.0 part 7a: month badges are not in BADGES; they are earned from the dibs.monthly marker.
test('month badges come from the monthly marker, never before, one per rewarded month', () => {
  assert.ok(isMonthBadge('month-2026-12'))
  assert.ok(!isMonthBadge('dayone'))
  assert.equal(monthBadgeId('2026-12'), 'month-2026-12')
  assert.ok(!has({ goals: [] }, 'month-2026-12')) // no marker: not earned
  assert.ok(has({ goals: [], monthly: { '2026-12': { at: iso(NOW) } } }, 'month-2026-12'))
  const two = evaluate({ goals: [], now: AFTER, monthly: { '2026-12': { at: iso(NOW) }, '2027-01': { at: iso(NOW) } } })
  assert.deepEqual(two.filter((x) => isMonthBadge(x.id)).map((x) => x.id).sort(), ['month-2026-12', 'month-2027-01'])
})

test('badgeCounts adds earned month badges to both numbers, never unearned months', () => {
  assert.deepEqual(badgeCounts({}), { earned: 0, total: BADGES.length })
  assert.deepEqual(badgeCounts({ first: { at: iso(NOW) } }), { earned: 1, total: BADGES.length })
  assert.deepEqual(badgeCounts({ first: { at: iso(NOW) }, 'month-2026-12': { at: iso(NOW) } }), { earned: 2, total: BADGES.length + 1 })
  assert.deepEqual(badgeCounts({ 'month-2026-12': { at: iso(NOW) }, 'month-2027-01': { at: iso(NOW) } }), { earned: 2, total: BADGES.length + 2 })
})

test('check records a month badge once from the marker and announces it', async () => {
  await check({ goals: [], now: NOW }) // seed: first run records silently
  const fresh = await check({ goals: [], monthly: { '2026-12': { at: iso(NOW) } }, now: NOW })
  assert.ok(fresh.includes('month-2026-12'))
  assert.ok(getBadges()['month-2026-12'])
  const again = await check({ goals: [], monthly: { '2026-12': { at: iso(NOW) } }, now: NOW })
  assert.ok(!again.includes('month-2026-12')) // never twice
})

test('nothing at all: only Cycle III, and only before 1 Dec', () => {
  assert.deepEqual(ids(evaluate({ goals: [], now: NOW })), ['cycle3'])
  assert.deepEqual(ids(evaluate({ goals: [], now: AFTER })), [])
  assert.ok(has({ now: CYCLE3_END - 1 }, 'cycle3'))
  assert.ok(!has({ now: CYCLE3_END }, 'cycle3'))
})

test('first, planted (moves do not count), with goalId', () => {
  const g = goal()
  assert.deepEqual(evaluate({ goals: [g], now: AFTER }), [{ id: 'first', goalId: g.id }])
  const moved = goal({ deposits: [dep(50, NOW, { kind: 'move' })] })
  assert.ok(!has({ goals: [moved] }, 'planted'))
  const real = goal({ deposits: [dep(100, NOW)] })
  assert.deepEqual(evaluate({ goals: [real], now: AFTER }).find((x) => x.id === 'planted'), { id: 'planted', goalId: real.id })
})

test('growing, sprout, orchard, forest from earned NIM; null counts as 0', () => {
  assert.ok(!has({ earnedNim: null }, 'growing'))
  assert.ok(has({ earnedNim: 0.01 }, 'growing'))
  assert.ok(!has({ earnedNim: 9.99 }, 'sprout'))
  assert.ok(has({ earnedNim: 10 }, 'sprout'))
  assert.ok(has({ earnedNim: 100 }, 'orchard') && !has({ earnedNim: 99 }, 'orchard'))
  assert.ok(has({ earnedNim: 1000 }, 'forest') && !has({ earnedNim: 999 }, 'forest'))
  assert.ok(has({ earnedNim: 10000 }, 'canopy') && !has({ earnedNim: 9999 }, 'canopy'))
})

test('halfway at 50 %', () => {
  assert.ok(!has({ goals: [goal({ deposits: [dep(499, NOW)] })] }, 'halfway'))
  assert.ok(has({ goals: [goal({ deposits: [dep(500, NOW)] })] }, 'halfway'))
})

test('patient: ready, or bought after an unlock', () => {
  assert.ok(has({ goals: [goal({ status: 'ready' })] }, 'patient'))
  assert.ok(!has({ goals: [goal({ status: 'redeemed' })] }, 'patient'))
  assert.ok(has({ goals: [goal({ status: 'redeemed', unlockSteps: [{ step: 'remove' }] })] }, 'patient'))
  assert.ok(!has({ goals: [goal({ status: 'unlocking' })] }, 'patient'))
})

test('dibs and the category badges from redeemed goals; fullset needs all five', () => {
  assert.ok(!has({ goals: [goal({ brandKey: 'steam' })] }, 'player'))
  const r = (brandKey) => goal({ status: 'redeemed', brandKey })
  assert.ok(has({ goals: [r('steam')] }, 'dibs'))
  assert.ok(has({ goals: [r('steam')] }, 'player'))
  assert.ok(has({ goals: [r('airbnb')] }, 'globe'))
  assert.ok(has({ goals: [r('netflix')] }, 'movie'))
  assert.ok(has({ goals: [r('ubereats')] }, 'foodie'))
  assert.ok(has({ goals: [r('amazon')] }, 'unboxed'))
  assert.ok(has({ goals: [r('somethingnew')] }, 'unboxed')) // unknown brand counts as shopping
  const four = [r('steam'), r('airbnb'), r('netflix'), r('ubereats')]
  assert.ok(!has({ goals: four }, 'fullset'))
  assert.ok(has({ goals: [...four, r('amazon')] }, 'fullset'))
})

test('ahead: 100 % reached on or before the deadline', () => {
  const deadline = NOW + 5 * DAY
  assert.ok(has({ goals: [goal({ deadline: iso(deadline), deposits: [dep(600, NOW - DAY), dep(400, deadline)] })] }, 'ahead'))
  assert.ok(!has({ goals: [goal({ deadline: iso(deadline), deposits: [dep(600, NOW - DAY), dep(400, deadline + 1)] })] }, 'ahead'))
  assert.ok(!has({ goals: [goal({ deposits: [dep(900, NOW)] })] }, 'ahead'))
})

test('comeback: a gap of more than 8 days, and on track now', () => {
  const start = NOW - 21 * DAY
  // 3 weeks into a 10-week plan of 100 NIM a week: 300 due by the end of week 3.
  const base = { createdAt: iso(start), deadline: iso(start + 70 * DAY) }
  const caughtUp = goal({ ...base, deposits: [dep(100, start + DAY), dep(200, start + 15 * DAY)] })
  assert.ok(has({ goals: [caughtUp], now: NOW }, 'comeback'))
  const noGap = goal({ ...base, deposits: [dep(100, start + DAY), dep(200, start + 8 * DAY)] })
  assert.ok(!has({ goals: [noGap], now: NOW }, 'comeback'))
  const stillBehind = goal({ ...base, deposits: [dep(50, start + DAY), dep(50, start + 15 * DAY)] })
  assert.ok(!has({ goals: [stillBehind], now: NOW }, 'comeback'))
})

test('juggler: 3 open goals; rebalancer: a move', () => {
  assert.ok(!has({ goals: [goal(), goal(), goal({ status: 'redeemed' })] }, 'juggler'))
  assert.ok(has({ goals: [goal(), goal(), goal({ status: 'unlocking' })] }, 'juggler'))
  assert.ok(has({ goals: [goal({ deposits: [dep(-20, NOW, { kind: 'move' })] })] }, 'rebalancer'))
  assert.ok(!has({ goals: [goal({ deposits: [dep(100, NOW)] })] }, 'rebalancer'))
})

test('spread: the share flag', () => {
  assert.ok(!has({ shared: false }, 'spread'))
  assert.ok(has({ shared: true }, 'spread'))
})

test('the first check records what is met without announcing it', async () => {
  const g = goal({ deposits: [dep(100, NOW)] })
  assert.deepEqual(await check({ goals: [g], now: NOW }), [])
  assert.deepEqual(Object.keys(getBadges()).sort(), ['cycle3', 'first', 'planted'])
  assert.equal(getBadges().first.goalId, g.id)
  assert.deepEqual(await check({ goals: [g], now: NOW }), [])
})

test('later checks announce new badges once', async () => {
  await check({ goals: [], now: NOW })
  assert.deepEqual(Object.keys(getBadges()), ['cycle3'])
  const g = goal()
  assert.deepEqual(await check({ goals: [g], now: NOW }), ['first'])
  assert.deepEqual(await check({ goals: [g], now: NOW }), [])
  setShared()
  assert.deepEqual(await check({ goals: [g], now: NOW }), ['spread'])
})

test('a recorded badge is never removed, even when its goal is deleted or Cycle III ends', async () => {
  await check({ goals: [], now: NOW })
  await check({ goals: [goal({ deposits: [dep(-5, NOW, { kind: 'move' })] })], now: NOW })
  assert.ok(getBadges().rebalancer)
  assert.deepEqual(await check({ goals: [], now: AFTER }), [])
  assert.deepEqual(Object.keys(getBadges()).sort(), ['cycle3', 'first', 'rebalancer'])
})

test('cycle3 is not recorded after 1 Dec on a new phone', async () => {
  await check({ goals: [], now: AFTER })
  assert.deepEqual(getBadges(), {})
  await check({ goals: [], now: NOW }) // the clock went back: it holds again, and is announced
  assert.ok(getBadges().cycle3)
})

test('Spread the word counts a completed share only (real-shares)', async () => {
  const { shareEarns } = await import('./badges.js')
  assert.equal(shareEarns('shared'), true) // navigator.share resolved: the only completion signal
  assert.equal(shareEarns('fallback'), false) // copy + save + X page: no completion signal, earns nothing
  assert.equal(shareEarns('cancelled'), false) // AbortError
  assert.equal(shareEarns('failed'), false)
  assert.equal(shareEarns(undefined), false)
})

test('Quests badges: dayone and days7 from full days, quests50 from daily plus weekly quests, count 24', () => {
  const day = (full, quests) => ({ full, quests, xp: 0, add: false })
  assert.ok(!has({ dailyDays: {} }, 'dayone'))
  assert.ok(has({ dailyDays: { d1: day(true, 3) } }, 'dayone'))
  assert.ok(!has({ dailyDays: { d1: day(true, 3) } }, 'days7'))
  const seven = {}; for (let i = 0; i < 7; i++) seven['d' + i] = day(true, 2)
  assert.ok(has({ dailyDays: seven }, 'days7'))
  assert.ok(!has({ dailyDays: seven, weeklyDone: 35 }, 'quests50')) // 14 daily + 35 weekly = 49
  assert.ok(has({ dailyDays: seven, weeklyDone: 36 }, 'quests50'))  // 14 + 36 = 50
  assert.equal(BADGES.length, 28)
})

// v2.2 Together: the Chipped in badge is earned on the first confirmed chip-in (chipSent > 0), and not before.
test('chipped earns from the first confirmed chip-in only', () => {
  assert.ok(!has({}, 'chipped'))
  assert.ok(!has({ chipSent: 0 }, 'chipped'))
  assert.ok(has({ chipSent: 1 }, 'chipped'))
  assert.ok(has({ chipSent: 5 }, 'chipped'))
})

// v1.3.0: the two new rules (lib/insights.js) earn best_week and weeks8, and change nothing else for the same inputs.
test('best_week and weeks8 earn from counted deposits, and leave every other badge unchanged', () => {
  const DEP = (nim, weeksAgo) => dep(nim, NOW - weeksAgo * 7 * DAY)
  // 8 weeks in a row, the 4th finished week beating the first three, plus a move (rebalancer) and earned NIM (growing).
  const deposits = [DEP(100, 8), DEP(200, 7), DEP(300, 6), DEP(900, 5), DEP(120, 4), DEP(130, 3), DEP(140, 2), DEP(150, 1), dep(-5, NOW, { kind: 'move' })]
  // A large target keeps the goal well under 50 %, so halfway/ahead stay out and the baseline is clean.
  const g = goal({ targetNim: 100000, deposits })
  const got = ids(evaluate({ goals: [g], earnedNim: 5, now: NOW }))
  assert.ok(got.includes('best_week'), 'best_week earned')
  assert.ok(got.includes('weeks8'), 'weeks8 earned')
  // Removing the two new ids gives exactly what the old rules gave for these inputs.
  const others = got.filter((x) => x !== 'best_week' && x !== 'weeks8')
  assert.deepEqual(others, ['cycle3', 'first', 'growing', 'planted', 'rebalancer'].sort())
})

// v1.2.11: a 'kept' entry is not a deposit and not a move; evaluate ignores it, and a recorded badge is never removed.
test('evaluate ignores a kept entry (not a deposit, not a move)', () => {
  const before = evaluate({ now: NOW, goals: [goal({ deposits: [dep(900, NOW - 5 * DAY)] })] })
  const after = evaluate({ now: NOW, goals: [goal({ deposits: [dep(900, NOW - 5 * DAY), dep(-100, NOW - DAY, { kind: 'kept' })] })] })
  assert.deepEqual(ids(after), ids(before))
  assert.ok(ids(after).includes('planted')) // the real deposit still earns it
  assert.ok(!ids(after).includes('rebalancer')) // a kept entry is not a move
})

test('check never removes a badge a kept entry would drop below its threshold', async () => {
  const g = goal({ targetNim: 1000, deposits: [dep(600, NOW - 5 * DAY)] }) // 60 % -> halfway met
  await check({ goals: [g], now: NOW }) // first run records everything met, silently
  assert.ok(getBadges().halfway)
  const dropped = { ...g, deposits: [...g.deposits, dep(-200, NOW - DAY, { kind: 'kept' })] } // 400 -> 40 %
  assert.ok(!evaluate({ now: NOW, goals: [dropped] }).some((x) => x.id === 'halfway')) // evaluate no longer lists it
  const announced = await check({ goals: [dropped], now: NOW })
  assert.ok(!announced.includes('halfway')) // nothing re-announced
  assert.ok(getBadges().halfway) // the recorded badge stays
})
