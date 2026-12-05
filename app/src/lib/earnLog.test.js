import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
}

const {
  addPoint, steps, segments, stepsByDay, periodLine, chartSeries, demoEarnLog,
  readLog, clearLog, noteVisit, CAP, STEP_MIN,
  toMs, launchGrowth, earnedAtLaunch, _resetLaunch,
  readablePoints, nearestRead, weekGrowth, thinSegment,
} = await import('./earnLog.js')
const { _resetLastVisit } = await import('./lastVisit.js')

const DAY = 864e5
const HOUR = 3_600_000
const ADDR = 'NQ11 TEST ADDR 0000 0000 0000 0000 0000 0001'
const SINCE = '2026-11-01T00:00:00.000Z'
const pt = (at, earned, pool = 'Garuda Pool') => ({ at, earned, pool })

beforeEach(() => { store.clear(); _resetLastVisit(); _resetLaunch() })

// --- addPoint ---
test('addPoint day one with no previous visit makes one point', () => {
  const log = addPoint(null, pt(1000, 5), { since: SINCE })
  assert.equal(log.since, SINCE)
  assert.deepEqual(log.points.map((p) => p.earned), [5])
})

test('addPoint day one seeds the previous visit then the current read (two points)', () => {
  const log = addPoint(null, pt(10_000, 7), { since: SINCE, prev: { value: 4, at: 2000 } })
  assert.deepEqual(log.points.map((p) => [p.at, p.earned]), [[2000, 4], [10_000, 7]])
})

test('addPoint ignores a previous visit that is not older than the read', () => {
  const log = addPoint(null, pt(1000, 7), { since: SINCE, prev: { value: 4, at: 5000 } })
  assert.equal(log.points.length, 1)
})

test('addPoint: at most one point per hour replaces the last with the newer figure', () => {
  let log = addPoint(null, pt(0, 5), { since: SINCE })
  log = addPoint(log, pt(HOUR - 1, 5.3), { since: SINCE }) // within the hour
  assert.deepEqual(log.points.map((p) => [p.at, p.earned]), [[HOUR - 1, 5.3]])
  log = addPoint(log, pt(HOUR * 3, 6), { since: SINCE }) // a new hour
  assert.deepEqual(log.points.map((p) => p.earned), [5.3, 6])
})

test('addPoint: a changed since drops the old log and starts again', () => {
  let log = addPoint(null, pt(0, 5), { since: SINCE })
  log = addPoint(log, pt(DAY, 6), { since: '2026-12-01T00:00:00.000Z' })
  assert.deepEqual(log.points.map((p) => p.earned), [6])
  assert.equal(log.since, '2026-12-01T00:00:00.000Z')
})

test('addPoint keeps a drop as a normal point', () => {
  let log = addPoint(null, pt(0, 5), { since: SINCE })
  log = addPoint(log, pt(DAY, 3), { since: SINCE })
  assert.deepEqual(log.points.map((p) => p.earned), [5, 3])
})

test('addPoint caps and thins old points to one a day beyond 60 days', () => {
  // 70 days of 10 points each, 2 hours apart: 700 points, all older than 60 days except the last day.
  let log = { since: SINCE, points: [] }
  const t0 = 0
  for (let d = 0; d < 70; d++) for (let k = 0; k < 10; k++) log.points.push(pt(t0 + d * DAY + k * 2 * HOUR, d + k / 100))
  // one more point today to trigger the cap
  log = addPoint(log, pt(t0 + 70 * DAY, 70), { since: SINCE })
  assert.ok(log.points.length <= CAP, `capped (${log.points.length})`)
  // old days are thinned to one point each; still sorted oldest first
  assert.ok(log.points.every((p, i) => i === 0 || log.points[i - 1].at <= p.at))
})

// --- steps / segments / stepsByDay ---
test('steps are gains of at least 0.01, drops excluded', () => {
  const s = steps([pt(1, 5), pt(2, 5.005), pt(3, 5.02), pt(4, 4)])
  assert.deepEqual(s.map((x) => x.at), [3]) // +0.005 too small, +0.015 kept at t=3, the drop to 4 skipped
})

test('steps counts each qualifying gain', () => {
  const s = steps([pt(1, 0), pt(2, 0.02), pt(3, 0.05), pt(4, 0.05)])
  assert.deepEqual(s.map((x) => Math.round(x.nim * 100) / 100), [0.02, 0.03])
})

test('segments split at a drop', () => {
  const segs = segments([pt(1, 1), pt(2, 2), pt(3, 1.5), pt(4, 3)])
  assert.equal(segs.length, 2)
  assert.deepEqual(segs[0].map((p) => p.earned), [1, 2])
  assert.deepEqual(segs[1].map((p) => p.earned), [1.5, 3])
})

test('stepsByDay folds several steps in a day into one row, newest first', () => {
  const d = (day, h) => new Date(2026, 10, day, h, 0).getTime()
  const s = steps([pt(d(1, 9), 0), pt(d(1, 12), 1), pt(d(1, 18), 1.5), pt(d(2, 9), 2.5)])
  const rows = stepsByDay(s)
  assert.equal(rows.length, 2)
  assert.deepEqual(rows.map((r) => r.day), ['2026-11-02', '2026-11-01'])
  assert.deepEqual(rows.map((r) => Math.round(r.nim * 100) / 100), [1, 1.5]) // day2 +1 (newest first), day1 +1 and +0.5
})

test('stepsByDay keeps the day\'s latest note time and its pool (for the History reward row)', () => {
  const d = (day, h) => new Date(2026, 10, day, h, 0).getTime()
  const s = steps([pt(d(1, 9), 0, 'Garuda Pool'), pt(d(1, 18), 1, 'Mint Pool'), pt(d(2, 10), 2, 'Mint Pool')])
  const rows = stepsByDay(s)
  assert.equal(rows[1].noteAt, d(1, 18)) // day 1: the 18:00 note, not midnight
  assert.equal(rows[1].pool, 'Mint Pool') // the pool kept with the latest note that day
  assert.equal(rows[0].pool, 'Mint Pool')
})

// --- periodLine ---
test('periodLine hidden with one point', () => {
  assert.equal(periodLine([pt(1, 5)], 5), null)
})

test('periodLine "in7" is the sum of the steps after the 7-to-9-day-old point', () => {
  const now = Date.now()
  const points = [pt(now - 20 * DAY, 2), pt(now - 8 * DAY, 5), pt(now - 1 * DAY, 9)]
  const r = periodLine(points, now)
  assert.equal(r.kind, 'in7')
  assert.equal(r.nim, 4) // the one step after the 8-day-old point: 5 -> 9
})

test('periodLine falls back to "since" (every step) when no point is 7 to 9 days old', () => {
  const now = Date.now()
  const points = [pt(now - 3 * DAY, 2), pt(now - 1 * DAY, 4)]
  const r = periodLine(points, now)
  assert.equal(r.kind, 'since')
  assert.equal(r.nim, 2) // the single step 2 -> 4
  assert.equal(r.date, points[0].at)
})

test('periodLine counts the steps, not the net, when a drop sits inside the period', () => {
  const now = Date.now()
  // +200 then a drop (no step) then +300: the net from the start point is 400, but the gains add up to 500.
  const points = [pt(now - 8 * DAY, 0), pt(now - 5 * DAY, 200), pt(now - 4 * DAY, 100), pt(now - 1 * DAY, 400)]
  const r = periodLine(points, now)
  assert.equal(r.kind, 'in7')
  assert.equal(r.nim, 500)
})

test('periodLine without a drop is unchanged (net equals the sum of steps)', () => {
  const now = Date.now()
  const points = [pt(now - 8 * DAY, 100), pt(now - 5 * DAY, 160), pt(now - 1 * DAY, 230)]
  const r = periodLine(points, now)
  assert.equal(r.kind, 'in7')
  assert.equal(r.nim, 130) // 230 - 100, same as the sum of steps 60 + 70
})

test('periodLine never shows a negative or zero amount', () => {
  const now = Date.now()
  const points = [pt(now - 8 * DAY, 9), pt(now - 1 * DAY, 5)] // only a drop: no step
  assert.equal(periodLine(points, now), null)
})

// --- chartSeries ---
test('chartSeries: dashed from since to the first point, solid ends at today', () => {
  const since = 0
  const points = [pt(5 * DAY, 2), pt(10 * DAY, 4)]
  const cs = chartSeries(points, { since, total: 5, now: 12 * DAY })
  assert.deepEqual(cs.dashed, { from: { at: 0, earned: 0 }, to: { at: 5 * DAY, earned: 2 } })
  assert.equal(cs.segments.length, 1)
  const last = cs.segments[0][cs.segments[0].length - 1]
  assert.deepEqual(last, { at: 12 * DAY, earned: 5 })
})

test('chartSeries: a new user has no dashed part', () => {
  const cs = chartSeries([pt(0, 0)], { since: 0, total: 0, now: HOUR })
  assert.equal(cs.dashed, null)
})

test('chartSeries: a drop makes two solid segments', () => {
  const points = [pt(1 * DAY, 2), pt(2 * DAY, 3), pt(3 * DAY, 1)]
  const cs = chartSeries(points, { since: 0, total: 2, now: 4 * DAY })
  assert.equal(cs.segments.length, 2)
})

test('chartSeries: the 30 day range drops older points and has no dashed part', () => {
  const now = 100 * DAY
  const points = [pt(10 * DAY, 1), pt(80 * DAY, 5), pt(95 * DAY, 8)]
  const cs = chartSeries(points, { since: 0, total: 9, now, range: '30d' })
  assert.equal(cs.dashed, null)
  assert.equal(cs.x0, now - 30 * DAY)
  const ats = cs.segments.flat().map((p) => p.at)
  assert.ok(ats.every((a) => a >= now - 30 * DAY))
})

// --- demoEarnLog ---
test('demoEarnLog ramps to the total, drop-free, Garuda, about three weeks', () => {
  const now = new Date(2026, 5, 15, 18, 0).getTime()
  const log = demoEarnLog(200, now)
  assert.ok(log.points.length >= 15 && log.points.length <= 22)
  assert.ok(log.points.every((p) => p.pool === 'Garuda Pool'))
  assert.ok(log.points.every((p, i) => i === 0 || p.earned >= log.points[i - 1].earned)) // drop-free
  assert.ok(Math.abs(log.points[log.points.length - 1].earned - 200) < 1)
  assert.ok(now - log.since >= 20 * DAY && now - log.since <= 26 * DAY)
})

test('demoEarnLog with no earnings yet is a single zero point', () => {
  const log = demoEarnLog(0, 1000)
  assert.deepEqual(log.points.map((p) => p.earned), [0])
})

// --- storage / noteVisit ---
test('noteVisit writes per address and is read back; clearLog removes it', () => {
  noteVisit(ADDR, { earned: 5, since: SINCE, pool: 'Garuda Pool', now: 1000 })
  assert.deepEqual(readLog(ADDR).points.map((p) => p.earned), [5])
  clearLog(ADDR)
  assert.equal(readLog(ADDR), null)
})

test('noteVisit skips an unreliable read (gap/switch) and a null earned', () => {
  assert.equal(noteVisit(ADDR, { earned: 5, since: SINCE, reliable: false, now: 1000 }), null)
  assert.equal(readLog(ADDR), null)
  assert.equal(noteVisit(ADDR, { earned: null, since: SINCE, now: 1000 }), null)
  assert.equal(readLog(ADDR), null)
})

test('noteVisit seeds day one from dibs.lastEarned, then stops seeding', () => {
  store.set('dibs.lastEarned', JSON.stringify({ value: 3, at: 500 }))
  _resetLastVisit()
  noteVisit(ADDR, { earned: 6, since: SINCE, now: 10_000 })
  assert.deepEqual(readLog(ADDR).points.map((p) => [p.at, p.earned]), [[500, 3], [10_000, 6]])
  noteVisit(ADDR, { earned: 7, since: SINCE, now: 10_000 + 2 * HOUR })
  assert.deepEqual(readLog(ADDR).points.map((p) => p.earned), [3, 6, 7]) // no second seed
})

// --- Bug 1: `since` as an ISO string (the empty chart on a real wallet) ---
test('toMs: a number stays, an ISO string parses, anything else is null', () => {
  assert.equal(toMs(1234), 1234)
  assert.equal(toMs(SINCE), Date.parse(SINCE))
  assert.equal(toMs(null), null)
  assert.equal(toMs(undefined), null)
  assert.equal(toMs('not a date'), null)
  assert.equal(toMs(NaN), null)
})

test('chartSeries: an ISO since gives the same finite chart as the numeric since (the empty-chart bug)', () => {
  const sinceMs = Date.parse(SINCE)
  const points = [pt(sinceMs + 5 * DAY, 2), pt(sinceMs + 10 * DAY, 4)]
  const now = sinceMs + 12 * DAY
  const num = chartSeries(points, { since: sinceMs, total: 5, now })
  const iso = chartSeries(points, { since: SINCE, total: 5, now })
  assert.deepEqual(iso, num) // an ISO string draws exactly what a number draws
  assert.ok(Number.isFinite(iso.x0) && Number.isFinite(iso.dashed.from.at)) // no NaN into the SVG
})

test('chartSeries: a null since falls back to the first point (finite x0)', () => {
  const points = [pt(5 * DAY, 2), pt(10 * DAY, 4)]
  const cs = chartSeries(points, { since: null, total: 5, now: 12 * DAY })
  assert.equal(cs.x0, points[0].at)
  assert.ok(Number.isFinite(cs.x0))
})

test('chartSeries: an unusable since string is treated as null, never NaN', () => {
  const points = [pt(5 * DAY, 2), pt(10 * DAY, 4)]
  const cs = chartSeries(points, { since: 'not a date', total: 5, now: 12 * DAY })
  assert.equal(cs.x0, points[0].at)
  assert.ok(Number.isFinite(cs.x0))
})

test('periodLine is since-free (it reads point.at): an ISO-since log still measures the period', () => {
  const now = Date.now()
  const points = [pt(now - 3 * DAY, 2), pt(now - 1 * DAY, 4)] // the log could carry an ISO since; periodLine never sees it
  const r = periodLine(points, now)
  assert.equal(r.kind, 'since')
  assert.equal(r.nim, 2)
  assert.ok(Number.isFinite(r.date))
})

test('addPoint: a saved ISO since and the same instant as a number do not restart the log', () => {
  const saved = { since: SINCE, points: [pt(0, 5)] } // as written on a phone, an ISO since
  const log = addPoint(saved, pt(3 * HOUR, 6), { since: Date.parse(SINCE) }) // same instant, different type
  assert.deepEqual(log.points.map((p) => p.earned), [5, 6]) // kept and extended, not dropped to [6]
})

// --- Bug 2: the Home line once per launch (launchGrowth + earnedAtLaunch) ---
test('launchGrowth: a rise is the growth; a drop, unknown or no previous is 0 (never negative)', () => {
  assert.equal(launchGrowth(101.5, 100), 1.5)
  assert.equal(launchGrowth(100, 100), 0)
  assert.equal(launchGrowth(90, 100), 0) // a drop, never negative
  assert.equal(launchGrowth(null, 100), 0)
  assert.equal(launchGrowth(100, null), 0)
  assert.equal(Math.round(launchGrowth(0.03, 0.02) * 100) / 100, 0.01) // 0.03 - 0.02 still counts as 0.01
})

test('Home line: a launch where the total grew reads the growth since the previous launch', () => {
  noteVisit(ADDR, { earned: 100, since: SINCE, now: 1000 }) // previous launch
  _resetLaunch() // a new launch
  noteVisit(ADDR, { earned: 101.5, since: SINCE, now: 1000 + 3 * HOUR })
  assert.equal(earnedAtLaunch(ADDR), 100) // the figure noted before this launch wrote its own
  assert.equal(launchGrowth(101.5, earnedAtLaunch(ADDR)), 1.5)
})

test('Home line: a launch where the total did not grow shows nothing', () => {
  noteVisit(ADDR, { earned: 100, since: SINCE, now: 1000 })
  _resetLaunch()
  noteVisit(ADDR, { earned: 100, since: SINCE, now: 1000 + 3 * HOUR })
  assert.equal(launchGrowth(100, earnedAtLaunch(ADDR)), 0)
})

test('Home line: reopening within the hour (note replaced, not added) does not bring the line back', () => {
  noteVisit(ADDR, { earned: 100, since: SINCE, now: 1000 })
  _resetLaunch() // reopened
  noteVisit(ADDR, { earned: 100, since: SINCE, now: 1000 + 10 * 60_000 }) // within the hour, unchanged
  assert.equal(readLog(ADDR).points.length, 1) // the last point is replaced, not added
  assert.equal(launchGrowth(100, earnedAtLaunch(ADDR)), 0) // still compares to the pre-launch 100
})

test('Home line: a first launch with a seeded log compares to the seed (dibs.lastEarned)', () => {
  store.set('dibs.lastEarned', JSON.stringify({ value: 98, at: 500 }))
  _resetLastVisit(); _resetLaunch()
  noteVisit(ADDR, { earned: 100, since: SINCE, now: 10_000 }) // day one: seeds 98, then notes 100
  assert.equal(earnedAtLaunch(ADDR), 98) // the seed is the previous figure
  assert.equal(launchGrowth(100, earnedAtLaunch(ADDR)), 2)
})

test('Home line: a drop since the last launch shows nothing, never negative', () => {
  noteVisit(ADDR, { earned: 100, since: SINCE, now: 1000 })
  _resetLaunch()
  noteVisit(ADDR, { earned: 90, since: SINCE, now: 1000 + 3 * HOUR })
  assert.equal(launchGrowth(90, earnedAtLaunch(ADDR)), 0)
})

// --- readablePoints / nearestRead: the chart's touch reading (v1.10.2) ---
const S = Date.parse('2026-11-01T00:00:00.000Z')
const NOW2 = S + 20 * DAY

test('readablePoints: a solid line answers every noted point and today; nearest snaps by time', () => {
  const points = [pt(S, 0), pt(S + 5 * DAY, 100), pt(S + 10 * DAY, 300)]
  const cs = chartSeries(points, { since: S, total: 420, now: NOW2 })
  const rp = readablePoints(cs)
  // first point sits at `since` with earned 0, so there is no dashed part: 3 noted points + today's end
  assert.deepEqual(rp.map((r) => Math.round(r.earned)), [0, 100, 300, 420])
  assert.equal(rp[rp.length - 1].earned, 420) // today's end is the lib/earned.js total
  assert.equal(nearestRead(rp, S + 5 * DAY + HOUR).earned, 100) // a touch near day 5 reads that point
})

test('readablePoints: on the dashed part only its two ends answer, a touch between snaps to the nearer', () => {
  const points = [pt(S + 2 * DAY, 100), pt(S + 6 * DAY, 240)]
  const cs = chartSeries(points, { since: S, total: 300, now: NOW2 })
  assert.ok(cs.dashed, 'has a dashed part')
  const rp = readablePoints(cs)
  assert.equal(rp[0].earned, 0) // the origin
  assert.equal(rp[0].origin, true)
  assert.equal(nearestRead(rp, S + (2 * DAY) / 3).earned, 0) // nearer the origin: reads 0, not interpolated
  assert.equal(nearestRead(rp, S + 2 * DAY * 0.75).earned, 100) // nearer the first point: reads 100
})

test('readablePoints: after a drop, every point of both segments answers', () => {
  const points = [pt(S, 0), pt(S + 4 * DAY, 500), pt(S + 6 * DAY, 200), pt(S + 9 * DAY, 350)]
  const cs = chartSeries(points, { since: S, total: 400, now: NOW2 })
  assert.equal(cs.segments.length, 2) // split at the drop
  const earns = readablePoints(cs).map((r) => Math.round(r.earned))
  for (const e of [0, 500, 200, 350, 400]) assert.ok(earns.includes(e), 'answers ' + e)
})

test('readablePoints: one point reads that point, the dashed origin and today', () => {
  const cs = chartSeries([pt(S + 3 * DAY, 50)], { since: S, total: 80, now: NOW2 })
  const rp = readablePoints(cs)
  assert.ok(rp.some((r) => r.origin && r.earned === 0))
  assert.ok(rp.some((r) => r.earned === 50))
  assert.ok(rp.some((r) => r.earned === 80))
})

test('readablePoints: an ISO since gives a finite origin at the parsed instant, never NaN', () => {
  const cs = chartSeries([pt(S + 2 * DAY, 100)], { since: new Date(S).toISOString(), total: 150, now: NOW2 })
  const origin = readablePoints(cs).find((r) => r.origin)
  assert.ok(origin && Number.isFinite(origin.at))
  assert.equal(origin.at, S)
})

test('nearestRead: nothing to read gives null', () => {
  assert.equal(nearestRead([], 1000), null)
})

// --- weekGrowth: the weekly recap's pool line (v1.10.2 part 2) ---
const WS = Date.parse('2026-11-23T00:00:00.000Z')
const WE = WS + 7 * DAY

test('weekGrowth covered: a note within 24h before the week, last-in-week minus that note', () => {
  const points = [pt(WS - 12 * HOUR, 100), pt(WS + 2 * DAY, 150), pt(WS + 5 * DAY, 200)]
  assert.deepEqual(weekGrowth(points, WS, WE), { nim: 100, sinceAt: null })
})

test('weekGrowth part: no note just before, two+ notes inside, last minus first with the first note time', () => {
  const points = [pt(WS - 3 * DAY, 90), pt(WS + 3 * DAY, 120), pt(WS + 6 * DAY, 160)]
  assert.deepEqual(weekGrowth(points, WS, WE), { nim: 40, sinceAt: WS + 3 * DAY })
})

test('weekGrowth: a drop inside the measured span hides the line', () => {
  const points = [pt(WS - 12 * HOUR, 100), pt(WS + 2 * DAY, 150), pt(WS + 4 * DAY, 120), pt(WS + 6 * DAY, 170)]
  assert.equal(weekGrowth(points, WS, WE), null)
})

test('weekGrowth: growth under 0.01 NIM hides the line', () => {
  assert.equal(weekGrowth([pt(WS - 12 * HOUR, 100), pt(WS + 3 * DAY, 100.005)], WS, WE), null)
})

test('weekGrowth: fewer than two notes and no note just before gives null', () => {
  assert.equal(weekGrowth([pt(WS + 3 * DAY, 100)], WS, WE), null)
  assert.equal(weekGrowth([pt(WS - 30 * HOUR, 100), pt(WS + 3 * DAY, 150)], WS, WE), null) // baseline older than 24h, one in week
})

test('weekGrowth: an empty log or bad bounds gives null, never a guess', () => {
  assert.equal(weekGrowth([], WS, WE), null)
  assert.equal(weekGrowth([pt(WS + DAY, 10)], null, WE), null)
})

// --- thinSegment: the shared "too thin to draw a line and fill" rule (v1.10.2) ---
test('thinSegment: a single point (or none) is always thin', () => {
  assert.equal(thinSegment(1, 999, 40), true)
  assert.equal(thinSegment(0, 999, 40), true)
})

test('thinSegment: thin by width, at the page (12) and the poster (80) thresholds', () => {
  assert.equal(thinSegment(3, 33, 80), true)  // a one-day run on the poster
  assert.equal(thinSegment(4, 66, 80), true)  // a two-day run on the poster
  assert.equal(thinSegment(2, 11, 12), true)  // same-day visit on the page
})

test('thinSegment: a normal-width run is not thin; the threshold itself is not thin', () => {
  assert.equal(thinSegment(3, 123, 80), false) // the drop sample's wider second segment draws
  assert.equal(thinSegment(2, 80, 80), false)  // exactly minPx draws
  assert.equal(thinSegment(2, 12, 12), false)
})

test('thinSegment: a non-finite span counts as thin, never draws a bad bar', () => {
  assert.equal(thinSegment(2, NaN, 40), true)
})
