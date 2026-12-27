// Bucketed admin stats (stats dashboard, part A). Memory mode (no Upstash): nothing touches disk, Render or any server.
// optedRange/makeBuckets are pure (events injected). rangeStats is tested with the module's own (empty) event store,
// controlled order counters, and a mocked or absent Friends server (fetch is never allowed to hit the network here).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeBuckets, optedRange } from './stats.js'
import { bump } from './counters.js'
import { rangeStats, clearRangeCache } from './adminStats.js'

const ev = (h, kind, at, data = {}) => ({ h, kind, at, data })
const T = (s) => Date.parse(`${s}T00:00:00Z`)

// ---- makeBuckets: ISO week (Monday, UTC) and calendar month (UTC), across the year change ------------------

test('makeBuckets groups ISO weeks (Monday, UTC) across the 2026->2027 year change', () => {
  const w = makeBuckets('2026-12-14', '2027-01-10', 'week')
  assert.deepEqual(w.map((b) => b.start), ['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04'])
  assert.deepEqual(w.map((b) => b.label), ['14 Dec', '21 Dec', '28 Dec', '4 Jan'])
  // The week of 28 Dec runs 28 Dec..3 Jan: it owns 30 Dec and 2 Jan (half-open [start, end)).
  const wk = w[2]
  assert.equal(wk.start, '2026-12-28')
  assert.equal(wk.end, '2027-01-04')
  assert.ok('2026-12-30' >= wk.start && '2026-12-30' < wk.end)
  assert.ok('2027-01-02' >= wk.start && '2027-01-02' < wk.end)
})

test('makeBuckets groups calendar months (UTC) across the year change', () => {
  const m = makeBuckets('2026-12-01', '2027-01-31', 'month')
  assert.deepEqual(m.map((b) => b.start), ['2026-12-01', '2027-01-01'])
  assert.deepEqual(m.map((b) => b.label), ['Dec 2026', 'Jan 2027'])
  assert.equal(m[0].end, '2027-01-01') // December ends at 1 Jan
  assert.equal(m[1].end, '2027-02-01')
})

// ---- optedRange: events land in the right bucket -----------------------------------------------------------

test('optedRange buckets each metric into the week that holds the event, across the year change', () => {
  const now = T('2027-01-11')
  const evs = [
    // device a: first event (new user) + active in the 28 Dec week; a verified deposit there too
    ev('a', 'app_open', '2026-12-30T10:00:00Z'),
    ev('a', 'goal_created', '2026-12-30T10:01:00Z', { goalId: 'g1', usd: 40 }),
    ev('a', 'deposit', '2026-12-30T10:02:00Z', { goalId: 'g1', depositId: 'd1', nim: 100, verified: true }),
    // device b: active in the 4 Jan week (new year), with a verified saved purchase and an instant one
    ev('b', 'app_open', '2027-01-05T09:00:00Z'),
    ev('b', 'goal_created', '2027-01-05T09:01:00Z', { goalId: 'g2', usd: 25 }),
    ev('b', 'purchase', '2027-01-06T09:00:00Z', { goalId: 'g2', itemId: 'steam-25', usd: 25, verified: true }),
    ev('b', 'purchase', '2027-01-06T09:05:00Z', { goalId: 'g3', itemId: 'steam-10', usd: 10, verified: true, instant: true }),
  ]
  const { buckets } = optedRange('2026-12-14', '2027-01-10', 'week', now, evs)
  const by = Object.fromEntries(buckets.map((b) => [b.start, b.opted]))
  assert.equal(by['2026-12-28'].newUsers, 1) // device a's first event
  assert.equal(by['2026-12-28'].active, 1)
  assert.equal(by['2026-12-28'].goalsCreated, 1)
  assert.equal(by['2026-12-28'].deposits, 1)
  assert.equal(by['2026-12-28'].nimDeposited, 100)
  assert.equal(by['2027-01-04'].newUsers, 1) // device b's first event, next year
  assert.equal(by['2027-01-04'].active, 1)
  assert.equal(by['2027-01-04'].boughtSaved, 1)
  assert.equal(by['2027-01-04'].boughtInstant, 1)
  assert.equal(by['2027-01-04'].goalsReached, 2) // g2 and g3 reached (purchased) that week
})

test('optedRange unlocks: counts distinct goals whose final remove step landed in the bucket, not raw steps', () => {
  const now = T('2027-01-01')
  const evs = [
    // g1: deactivate + retire in the 7 Dec week, then remove in the 14 Dec week -> one unlock, in the 14 Dec week only
    ev('a', 'unlock_step', '2026-12-08T00:00:00Z', { goalId: 'g1', step: 'deactivate', mode: 'card' }),
    ev('a', 'unlock_step', '2026-12-09T00:00:00Z', { goalId: 'g1', step: 'retire', mode: 'card' }),
    ev('a', 'unlock_step', '2026-12-15T00:00:00Z', { goalId: 'g1', step: 'remove', mode: 'card' }),
    // g2: a withdraw remove in the 14 Dec week -> also counts (the final step, either mode)
    ev('b', 'unlock_step', '2026-12-16T00:00:00Z', { goalId: 'g2', step: 'remove', mode: 'withdraw' }),
    // g3: deactivate only, never removed -> never counted
    ev('a', 'unlock_step', '2026-12-15T00:00:00Z', { goalId: 'g3', step: 'deactivate', mode: 'card' }),
  ]
  const { buckets } = optedRange('2026-12-07', '2026-12-27', 'week', now, evs)
  const by = Object.fromEntries(buckets.map((b) => [b.start, b.opted.unlocks]))
  assert.equal(by['2026-12-07'], 0) // deactivate / retire are not the final step
  assert.equal(by['2026-12-14'], 2) // g1 (card remove) + g2 (withdraw remove)
  assert.equal(by['2026-12-21'], 0)
})

// ---- cohort math: w1/w2/w4/w8, null while the week is not over --------------------------------------------

test('optedRange cohorts: w1/w2/w4/w8 counts, and null for a week that is not over yet', () => {
  const now = T('2026-12-28') // the 28 Dec week (w8 of the 2 Nov cohort) is only just starting
  const evs = [
    // device a: first open 2 Nov -> cohort week 2 Nov. Returns in week 1 (9 Nov) and week 4 (30 Nov).
    ev('a', 'app_open', '2026-11-02T08:00:00Z'),
    ev('a', 'app_open', '2026-11-09T08:00:00Z'),
    ev('a', 'app_open', '2026-11-30T08:00:00Z'),
    // device b: first open 3 Nov -> same cohort. Returns in week 1 (10 Nov) and week 2 (16 Nov).
    ev('b', 'app_open', '2026-11-03T08:00:00Z'),
    ev('b', 'app_open', '2026-11-10T08:00:00Z'),
    ev('b', 'app_open', '2026-11-16T08:00:00Z'),
  ]
  const { cohorts } = optedRange('2026-11-02', '2026-12-28', 'week', now, evs)
  const row = cohorts.find((c) => c.start === '2026-11-02')
  assert.equal(row.people, 2)
  assert.equal(row.w1, 2) // a (9 Nov) + b (10 Nov, same ISO week)
  assert.equal(row.w2, 1) // only b (16 Nov)
  assert.equal(row.w4, 1) // only a (30 Nov)
  assert.equal(row.w8, null) // the 28 Dec week is not over yet at `now`
})

// ---- medianDaysToGoal: the 3-goal floor, the median math, and the no-gap filter ----------------------------

test('optedRange medianDaysToGoal: null until at least 3 real-gap goals, then the median (even count = mean of the middle two)', () => {
  const now = T('2026-12-28')
  const created = (g) => ev('a', 'goal_created', '2026-11-02T00:00:00Z', { goalId: g })
  const bought = (g, at) => ev('a', 'purchase', at, { goalId: g, verified: true })

  // no reached goal -> null, and nothing counted
  const none = optedRange('2026-11-02', '2026-12-28', 'week', now, [created('g1')])
  assert.equal(none.now.medianDaysToGoal, null)
  assert.equal(none.now.reachedCount, 0)

  // two reached goals -> still below the 3-goal floor: null, but both are counted in reachedCount
  const two = optedRange('2026-11-02', '2026-12-28', 'week', now, [
    created('g1'), bought('g1', '2026-11-12T00:00:00Z'), // 10 days
    created('g2'), bought('g2', '2026-11-22T00:00:00Z'), // 20 days
  ])
  assert.equal(two.now.medianDaysToGoal, null) // "Too few reached goals yet"
  assert.equal(two.now.reachedCount, 2)

  // three reached goals -> the middle one (10, 15, 20 -> 15)
  const three = optedRange('2026-11-02', '2026-12-28', 'week', now, [
    created('g1'), bought('g1', '2026-11-12T00:00:00Z'), // 10 days
    created('g2'), bought('g2', '2026-11-17T00:00:00Z'), // 15 days
    created('g3'), bought('g3', '2026-11-22T00:00:00Z'), // 20 days
  ])
  assert.equal(three.now.medianDaysToGoal, 15)
  assert.equal(three.now.reachedCount, 3)

  // four reached goals -> the mean of the middle two (10, 15, 20, 30 -> (15 + 20) / 2 = 17.5)
  const four = optedRange('2026-11-02', '2026-12-28', 'week', now, [
    created('g1'), bought('g1', '2026-11-12T00:00:00Z'), // 10 days
    created('g2'), bought('g2', '2026-11-17T00:00:00Z'), // 15 days
    created('g3'), bought('g3', '2026-11-22T00:00:00Z'), // 20 days
    created('g4'), bought('g4', '2026-12-02T00:00:00Z'), // 30 days
  ])
  assert.equal(four.now.medianDaysToGoal, 17.5)
  assert.equal(four.now.reachedCount, 4)
})

test('optedRange medianDaysToGoal: drops goals with no real gap (created and reached the same session)', () => {
  const now = T('2026-12-28')
  const evs = [
    // three same-moment goals: created and reached within minutes (a same-session / same-upload artifact) -> excluded
    ev('a', 'goal_created', '2026-11-05T10:00:00Z', { goalId: 'z1' }),
    ev('a', 'purchase', '2026-11-05T10:00:30Z', { goalId: 'z1', verified: true }), // 30 s
    ev('a', 'goal_created', '2026-11-06T10:00:00Z', { goalId: 'z2' }),
    ev('a', 'purchase', '2026-11-06T10:05:00Z', { goalId: 'z2', verified: true }), // 5 min
    ev('a', 'goal_created', '2026-11-07T10:00:00Z', { goalId: 'z3' }),
    ev('a', 'unlock_step', '2026-11-07T10:20:00Z', { goalId: 'z3', step: 'deactivate', mode: 'card' }), // 20 min
    // three real-gap goals -> the only ones that count
    ev('b', 'goal_created', '2026-11-02T00:00:00Z', { goalId: 'g1' }),
    ev('b', 'purchase', '2026-11-05T00:00:00Z', { goalId: 'g1', verified: true }), // 3 days
    ev('b', 'goal_created', '2026-11-02T00:00:00Z', { goalId: 'g2' }),
    ev('b', 'purchase', '2026-11-06T12:00:00Z', { goalId: 'g2', verified: true }), // 4.5 days
    ev('b', 'goal_created', '2026-11-02T00:00:00Z', { goalId: 'g3' }),
    ev('b', 'purchase', '2026-11-08T00:00:00Z', { goalId: 'g3', verified: true }), // 6 days
  ]
  const { now: cur } = optedRange('2026-11-02', '2026-12-28', 'week', now, evs)
  assert.equal(cur.reachedCount, 3) // only the three real-gap goals; the three same-moment ones say nothing
  assert.equal(cur.medianDaysToGoal, 4.5) // median of 3, 4.5, 6
})

test('optedRange goalWithin7: base = new users in range with a full 7-day window, count = those who made a goal in 7 days', () => {
  const now = T('2026-12-01')
  const evs = [
    // A: first event 2 Nov (in range, 29 days old), goal 3 days later -> base + count
    ev('a', 'app_open', '2026-11-02T00:00:00Z'),
    ev('a', 'goal_created', '2026-11-05T00:00:00Z', { goalId: 'ga' }),
    // B: first event 3 Nov, goal 12 days later (> 7) -> base only
    ev('b', 'app_open', '2026-11-03T00:00:00Z'),
    ev('b', 'goal_created', '2026-11-15T00:00:00Z', { goalId: 'gb' }),
    // C: first event 4 Nov, no goal -> base only
    ev('c', 'app_open', '2026-11-04T00:00:00Z'),
    // D: first event 28 Nov, only 3 days before now -> window not over, excluded
    ev('d', 'app_open', '2026-11-28T00:00:00Z'),
    ev('d', 'goal_created', '2026-11-28T06:00:00Z', { goalId: 'gd' }),
    // E: first event 20 Oct, before the range -> excluded
    ev('e', 'app_open', '2026-10-20T00:00:00Z'),
    ev('e', 'goal_created', '2026-10-21T00:00:00Z', { goalId: 'ge' }),
  ]
  const { now: cur } = optedRange('2026-11-02', '2026-11-30', 'week', now, evs)
  assert.deepEqual(cur.goalWithin7, { base: 3, count: 1 }) // base A,B,C; count A only
})

// ---- funnel and now (all time, opted-in) -------------------------------------------------------------------

test('optedRange funnel and now count distinct goals and devices, all time', () => {
  const now = T('2026-12-01')
  const evs = [
    // g1: created, verified deposit, verified saved purchase -> created/firstDeposit/reached/bought (ended)
    ev('a', 'goal_created', '2026-11-02T00:00:00Z', { goalId: 'g1', usd: 50 }),
    ev('a', 'deposit', '2026-11-03T00:00:00Z', { goalId: 'g1', depositId: 'd1', nim: 200, verified: true }),
    ev('a', 'purchase', '2026-11-10T00:00:00Z', { goalId: 'g1', usd: 50, verified: true }),
    // g2: created + card deactivate (reached 100%, release not finished) -> reached, still active. The nested funnel
    // also credits it the earlier first-deposit step, so firstDeposit >= reached stays true.
    ev('a', 'goal_created', '2026-11-04T00:00:00Z', { goalId: 'g2', usd: 30 }),
    ev('a', 'unlock_step', '2026-11-20T00:00:00Z', { goalId: 'g2', step: 'deactivate', mode: 'card' }),
    // consent from a second device -> sharers 2, people 2
    ev('b', 'app_open', '2026-11-05T00:00:00Z'),
    ev('a', 'consent', '2026-11-02T00:00:00Z', { value: 'yes' }),
    ev('b', 'consent', '2026-11-05T00:00:00Z', { value: 'yes' }),
  ]
  const { funnel, now: cur } = optedRange('2026-11-02', '2026-11-30', 'week', now, evs)
  // g1 bought-after-saving sits at the last stage (and so is counted in every earlier one); g2 stops at reached.
  assert.deepEqual(funnel, { goalCreated: 2, firstDeposit: 2, reached: 2, unlocked: 1, bought: 1 })
  assert.equal(cur.people, 2)
  assert.equal(cur.sharers, 2)
  assert.equal(cur.reachedCount, 2)
  assert.equal(cur.activeGoals, 1) // g1 ended (bought), g2 still active
  assert.equal(cur.avgGoalUsd, 30) // only the active goal g2 contributes
})

test('optedRange medianDaysToGoal ignores instant buys (no saving), counting only goals with a saved reach time', () => {
  const now = T('2026-12-28')
  const evs = [
    // g1: saved the honest way, card unlock 12 days after creation -> reach = 12 days
    ev('a', 'goal_created', '2026-11-02T00:00:00Z', { goalId: 'g1' }),
    ev('a', 'unlock_step', '2026-11-14T00:00:00Z', { goalId: 'g1', step: 'deactivate', mode: 'card' }),
    // g2: saved, non-instant purchase 8 days after creation -> reach = 8 days
    ev('a', 'goal_created', '2026-11-02T00:00:00Z', { goalId: 'g2' }),
    ev('a', 'purchase', '2026-11-10T00:00:00Z', { goalId: 'g2', verified: true }),
    // g3 and g4: instant buys, goal created and bought the same moment -> no saved reach time, excluded from the median
    ev('b', 'goal_created', '2026-11-05T00:00:00Z', { goalId: 'g3' }),
    ev('b', 'purchase', '2026-11-05T00:00:00Z', { goalId: 'g3', verified: true, instant: true }),
    ev('b', 'goal_created', '2026-11-06T00:00:00Z', { goalId: 'g4' }),
    ev('b', 'purchase', '2026-11-06T00:00:00Z', { goalId: 'g4', verified: true, instant: true }),
  ]
  const { now: cur } = optedRange('2026-11-02', '2026-12-28', 'week', now, evs)
  assert.equal(cur.reachedCount, 2) // only g1 and g2, the two saved reaches; the two instant buys are not counted
  assert.equal(cur.medianDaysToGoal, null) // 2 saved reaches is below the 3-goal floor -> "Too few reached goals yet"
})

test('optedRange medianDaysToGoal: "–" when only instant buys exist (no saved reach at all)', () => {
  const now = T('2026-12-28')
  const { now: cur } = optedRange('2026-11-02', '2026-12-28', 'week', now, [
    ev('a', 'goal_created', '2026-11-05T00:00:00Z', { goalId: 'g1' }),
    ev('a', 'purchase', '2026-11-05T00:00:00Z', { goalId: 'g1', verified: true, instant: true }),
  ])
  assert.equal(cur.medianDaysToGoal, null) // the page renders null as "–" with "Too few reached goals yet"
  assert.equal(cur.reachedCount, 0)
})

test('optedRange funnel never grows step to step, and excludes withdraw-mode unlocks and not-removed goals', () => {
  const now = T('2026-12-28')
  const evs = [
    // g1: full saved path, card unlock finished (remove) then bought -> reaches every stage
    ev('a', 'goal_created', '2026-11-02T00:00:00Z', { goalId: 'g1' }),
    ev('a', 'deposit', '2026-11-03T00:00:00Z', { goalId: 'g1', depositId: 'd1', nim: 100, verified: true }),
    ev('a', 'unlock_step', '2026-11-10T00:00:00Z', { goalId: 'g1', step: 'deactivate', mode: 'card' }),
    ev('a', 'unlock_step', '2026-11-12T00:00:00Z', { goalId: 'g1', step: 'remove', mode: 'card' }),
    ev('a', 'purchase', '2026-11-12T00:00:00Z', { goalId: 'g1', verified: true }),
    // g2: withdraw-mode unlock (money back). Not a step toward a card -> counts only as goal created (+ first deposit).
    ev('b', 'goal_created', '2026-11-04T00:00:00Z', { goalId: 'g2' }),
    ev('b', 'deposit', '2026-11-05T00:00:00Z', { goalId: 'g2', depositId: 'd2', nim: 100, verified: true }),
    ev('b', 'unlock_step', '2026-11-20T00:00:00Z', { goalId: 'g2', step: 'deactivate', mode: 'withdraw' }),
    ev('b', 'unlock_step', '2026-11-22T00:00:00Z', { goalId: 'g2', step: 'remove', mode: 'withdraw' }),
    // g3: reached (card deactivate) but never finished the release -> reached, not unlocked
    ev('c', 'goal_created', '2026-11-06T00:00:00Z', { goalId: 'g3' }),
    ev('c', 'unlock_step', '2026-11-25T00:00:00Z', { goalId: 'g3', step: 'deactivate', mode: 'card' }),
  ]
  const { funnel } = optedRange('2026-11-02', '2026-12-28', 'week', now, evs)
  assert.deepEqual(funnel, { goalCreated: 3, firstDeposit: 3, reached: 2, unlocked: 1, bought: 1 })
  // the hard guarantee: every step is <= the step before it
  const order = ['goalCreated', 'firstDeposit', 'reached', 'unlocked', 'bought']
  for (let i = 1; i < order.length; i++) assert.ok(funnel[order[i]] <= funnel[order[i - 1]], `${order[i]} <= ${order[i - 1]}`)
})

// ---- rangeStats: params, legacy, exact merge, Friends, cache, shape ---------------------------------------

test('rangeStats returns null for a bad bucket or a bad/too-wide range (the route turns null into 400)', async () => {
  clearRangeCache()
  assert.equal(await rangeStats({ from: '2026-11-02', to: '2026-12-28', bucket: 'day' }), null)
  assert.equal(await rangeStats({ from: 'nope', to: '2026-12-28', bucket: 'week' }), null)
  assert.equal(await rangeStats({ from: '2026-12-28', to: '2026-11-02', bucket: 'week' }), null) // from after to
  assert.equal(await rangeStats({ from: '2025-01-01', to: '2026-12-31', bucket: 'week' }), null) // > 400 days
})

test('rangeStats merges the exact daily counters into the right bucket and exposes catalogAnswers', async () => {
  clearRangeCache()
  bump({ created: 3, delivered: 2, usd_cents_delivered: 5000 }, '2026-11-10') // a Tuesday -> the 9 Nov week
  const r = await rangeStats({ from: '2026-11-02', to: '2026-11-15', bucket: 'week' }, T('2026-12-01'))
  const wk = r.buckets.find((b) => b.start === '2026-11-09')
  assert.equal(wk.exact.ordersCreated, 3)
  assert.equal(wk.exact.ordersDelivered, 2)
  assert.equal(wk.exact.usdCentsDelivered, 5000)
  assert.equal(typeof wk.exact.catalogAnswers, 'number') // present even before the counter has data
  assert.equal(typeof wk.exact.catalogFallback, 'number') // merged from the catalog-fallback map
})

test('rangeStats: Friends server did not answer -> friendsOk false, Friends fields null, the rest still loads', async () => {
  clearRangeCache()
  process.env.FRIENDS_ADMIN_URL = 'https://friends.invalid'
  process.env.FRIENDS_ADMIN_KEY = 'x'
  const origFetch = global.fetch
  global.fetch = () => Promise.reject(new Error('network down'))
  try {
    const r = await rangeStats({ from: '2026-11-02', to: '2026-11-29', bucket: 'week' }, T('2026-12-01'))
    assert.equal(r.friendsOk, false)
    assert.ok(r.buckets.length > 0)
    for (const b of r.buckets) {
      assert.equal(b.exact.friendsRegistered, null)
      assert.equal(b.exact.giftsSent, null)
      assert.equal(b.exact.boardJoins, null)
      assert.equal(typeof b.exact.ordersCreated, 'number') // the exact (non-Friends) side still answers
    }
  } finally {
    global.fetch = origFetch
    delete process.env.FRIENDS_ADMIN_URL
    delete process.env.FRIENDS_ADMIN_KEY
  }
})

test('rangeStats: when Friends answers, its daily counters land in the right bucket with our field names', async () => {
  clearRangeCache()
  process.env.FRIENDS_ADMIN_URL = 'https://friends.example'
  process.env.FRIENDS_ADMIN_KEY = 'k'
  const origFetch = global.fetch
  let sentKey = null
  global.fetch = (url, opts) => {
    sentKey = opts?.headers?.['x-admin-key']
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ days: { '2026-11-10': { registered: 4, gifts_sent: 2, gifts_opened: 1, gifts_expired: 1, wishlist_adds: 3, board_joins: 1 } } }) })
  }
  try {
    const r = await rangeStats({ from: '2026-11-02', to: '2026-11-15', bucket: 'week' }, T('2026-12-01'))
    assert.equal(r.friendsOk, true)
    assert.equal(sentKey, 'k') // the key is sent to Friends, never returned
    const wk = r.buckets.find((b) => b.start === '2026-11-09')
    assert.equal(wk.exact.friendsRegistered, 4)
    assert.equal(wk.exact.giftsSent, 2)
    assert.equal(wk.exact.giftsOpened, 1)
    assert.equal(wk.exact.giftsExpired, 1)
    assert.equal(wk.exact.wishlistAdds, 3)
    assert.equal(wk.exact.boardJoins, 1)
  } finally {
    global.fetch = origFetch
    delete process.env.FRIENDS_ADMIN_URL
    delete process.env.FRIENDS_ADMIN_KEY
  }
})

test('rangeStats caches per (from, to, bucket) for 10 minutes, and clears on demand', async () => {
  clearRangeCache()
  const args = { from: '2026-11-02', to: '2026-11-29', bucket: 'month' }
  const base = T('2026-12-01')
  const a = await rangeStats(args, base)
  const b = await rangeStats(args, base + 9 * 60 * 1000) // within 10 min
  assert.equal(a, b) // same cached object
  assert.equal(b.updatedAt, a.updatedAt) // the stamp does not move on a cache hit
  const c = await rangeStats(args, base + 11 * 60 * 1000) // past 10 min -> recomputed
  assert.notEqual(c, a)
  assert.equal(a.cachedFor, 600)
})

test('rangeStats returns counts only: no field outside the spec shape (no ids, names, hashes)', async () => {
  clearRangeCache()
  const r = await rangeStats({ from: '2026-11-02', to: '2026-12-27', bucket: 'week' }, T('2026-12-28'))
  assert.deepEqual(Object.keys(r).sort(), ['buckets', 'cachedFor', 'cohorts', 'friendsOk', 'funnel', 'now', 'updatedAt'])
  assert.deepEqual(Object.keys(r.buckets[0]).sort(), ['exact', 'label', 'opted', 'start'])
  assert.deepEqual(Object.keys(r.buckets[0].opted).sort(),
    ['active', 'boughtInstant', 'boughtSaved', 'deposits', 'goalsCreated', 'goalsReached', 'newUsers', 'nimDeposited', 'unlocks'])
  assert.deepEqual(Object.keys(r.buckets[0].exact).sort(),
    ['bitrefill429', 'boardJoins', 'catalogAnswers', 'catalogFallback', 'friendsRegistered', 'giftsExpired', 'giftsOpened', 'giftsSent', 'ordersCreated', 'ordersDelivered', 'ordersFailed', 'slow', 'usdCentsDelivered', 'wishlistAdds'])
  assert.deepEqual(Object.keys(r.now).sort(), ['activeGoals', 'avgGoalUsd', 'goalWithin7', 'medianDaysToGoal', 'people', 'reachedCount', 'sharers'])
  assert.deepEqual(Object.keys(r.now.goalWithin7).sort(), ['base', 'count'])
  assert.deepEqual(Object.keys(r.funnel).sort(), ['bought', 'firstDeposit', 'goalCreated', 'reached', 'unlocked'])
  assert.deepEqual(Object.keys(r.cohorts[0]).sort(), ['people', 'start', 'w1', 'w2', 'w4', 'w8'])
})

// ---- the route: same adminOk gate, legacy compatibility, 400 on a bad range -------------------------------

test('GET /api/admin/stats: 404 on a bad key, legacy answer without params, bucketed answer with params, 400 on a bad range', async () => {
  process.env.ADMIN_KEY = 'test-admin-key'
  delete process.env.FRIENDS_ADMIN_URL // no Friends network from the route test
  delete process.env.FRIENDS_ADMIN_KEY
  const { app } = await import('./index.js')
  const key = { 'x-admin-key': 'test-admin-key' }

  const noKey = await app.request('/api/admin/stats?from=2026-11-02&to=2026-12-27&bucket=week')
  assert.equal(noKey.status, 404)
  const wrong = await app.request('/api/admin/stats?from=2026-11-02&to=2026-12-27&bucket=week', { headers: { 'x-admin-key': 'nope' } })
  assert.equal(wrong.status, 404)

  // No params: the original all-time answer (has `people`, has no `buckets`).
  const legacy = await app.request('/api/admin/stats', { headers: key })
  assert.equal(legacy.status, 200)
  const lb = await legacy.json()
  assert.ok('people' in lb)
  assert.equal('buckets' in lb, false)

  // With params: the bucketed answer.
  const ranged = await app.request('/api/admin/stats?from=2026-11-02&to=2026-12-27&bucket=week', { headers: key })
  assert.equal(ranged.status, 200)
  const rb = await ranged.json()
  assert.ok(Array.isArray(rb.buckets))
  assert.equal(rb.friendsOk, false)

  // Bad range / bad bucket: 400.
  const bad = await app.request('/api/admin/stats?from=2026-12-27&to=2026-11-02&bucket=week', { headers: key })
  assert.equal(bad.status, 400)
  const badBucket = await app.request('/api/admin/stats?from=2026-11-02&to=2026-12-27&bucket=day', { headers: key })
  assert.equal(badBucket.status, 400)

  delete process.env.ADMIN_KEY
})
