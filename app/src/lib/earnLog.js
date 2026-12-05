// The visit log behind the Rewards page (v1.10 "Your rewards"). NOT a payout list: a wallet's pool payouts cannot be
// listed on chain (part 1b). Instead, each time the app reads a reliable earned total it notes it here, and the Rewards
// page explains how the total (always lib/earned.js) grew between visits. A step is growth between two visits, never a
// payout: no count of payouts, no time of its own, nothing negative.
//
// dibs.earnLog = { [address]: { since, points: [{ at, earned, pool }] } }, points oldest first. `since` is the chart's
// origin (where earned was 0, from lib/earned.js), not a point. pool is the user's pool name at the note, or null.
//
// No new network request: the earned figure is already read at each opening (App.jsx runBadgeCheck, the same read that
// feeds recordEarned). This module only stores and shapes it.
import { useEffect, useState } from 'react'
import { previousEarned } from './lastVisit.js'

const KEY = 'dibs.earnLog'
const HOUR = 3_600_000
const DAY = 864e5
export const CAP = 400 // most points kept
const THIN_AFTER_DAYS = 60 // beyond the cap, points older than this are thinned to one a day
export const STEP_MIN = 0.01 // a step counts from 0.01 NIM

const dayKey = (at) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dayStart = (at) => { const d = new Date(at); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }

// `since` comes from lib/profileStats.js as an ISO string on a real wallet (new Date(now).toISOString()), but the Lab
// and the tests pass a number. Turn it into milliseconds once, at the edge: a finite number stays, an ISO string is
// parsed, anything unusable (null, NaN, an unparseable string) becomes null. The arithmetic below (and the chart) then
// only ever works on a number, never on a string (which gave NaN and drew an empty chart).
export function toMs(since) {
  if (typeof since === 'number') return Number.isFinite(since) ? since : null
  if (typeof since === 'string') { const t = Date.parse(since); return Number.isFinite(t) ? t : null }
  return null
}

// --- Pure shaping helpers ---

// Beyond the cap, thin points older than 60 days to the last one of each local day; if still over, drop the oldest.
function thin(log, cap = CAP) {
  if (log.points.length <= cap) return log
  const now = log.points[log.points.length - 1].at
  const cutoff = now - THIN_AFTER_DAYS * DAY
  const old = log.points.filter((p) => p.at < cutoff)
  const recent = log.points.filter((p) => p.at >= cutoff)
  const byDay = new Map()
  for (const p of old) byDay.set(dayKey(p.at), p) // oldest-first: the last write per day is the newest of that day
  let points = [...byDay.values(), ...recent].sort((a, b) => a.at - b.at)
  if (points.length > cap) points = points.slice(points.length - cap)
  return { ...log, points }
}

// Note a reading. On day one (no log yet) seed with the previous visit from dibs.lastEarned, then this reading. When
// `since` changes (a new base, a new staker), drop the old log and start again. At most one point per hour: within the
// hour, replace the last point with the newer figure. A drop is kept as a normal point (segments() splits the chart).
export function addPoint(log, point, { since, prev = null, cap = CAP } = {}) {
  const p = { at: point.at, earned: Number(point.earned), pool: point.pool ?? null }
  if (!log || !Array.isArray(log.points)) {
    const points = []
    if (prev && Number.isFinite(Number(prev.value)) && prev.at && prev.at < p.at) {
      points.push({ at: prev.at, earned: Number(prev.value), pool: p.pool })
    }
    points.push(p)
    return { since, points }
  }
  // Compare like with like: a log saved on a phone keeps its ISO `since`, so compare instants (toMs), not the raw
  // string vs a number. The same base must not look "changed" and restart the log just because this release reads it.
  if (toMs(log.since) !== toMs(since)) return { since, points: [p] }
  const points = log.points.slice()
  const last = points[points.length - 1]
  if (last && p.at - last.at < HOUR) points[points.length - 1] = p
  else points.push(p)
  return thin({ since, points }, cap)
}

// Growth between consecutive points, kept only when it is 0.01 NIM or more. A drop makes no step.
export function steps(points = []) {
  const out = []
  for (let i = 1; i < points.length; i++) {
    const nim = points[i].earned - points[i - 1].earned
    if (nim >= STEP_MIN) out.push({ at: points[i].at, nim, pool: points[i].pool ?? null })
  }
  return out
}

// Is a solid run too thin to draw as a line and a fill (it would read as a vertical sliver or bar)? A run of one point
// always is; otherwise it is when it spans fewer than minPx on screen. Shared by the Rewards page (SVG, ~12 px on its
// 300-wide chart) and the share poster (~40 px on the 1080 image), so the rule lives in one place.
export const thinSegment = (pointCount, spanPx, minPx) => pointCount < 2 || !(spanPx >= minPx)

// Split the points into solid runs, a new run starting at each drop (so the chart never draws a line down).
export function segments(points = []) {
  const out = []
  let cur = []
  for (let i = 0; i < points.length; i++) {
    if (i > 0 && points[i].earned < points[i - 1].earned - 1e-9) { if (cur.length) out.push(cur); cur = [] }
    cur.push(points[i])
  }
  if (cur.length) out.push(cur)
  return out
}

// Steps folded into local days (several steps in a day make one row), newest first, only days that grew. `at` is the
// local midnight (for sorting and the date); `noteAt` is the time of the day's latest note and `pool` is that note's
// pool, so a History reward row shows the time and the pool kept with the note (old rows keep the old name).
export function stepsByDay(stepList = []) {
  const by = new Map()
  for (const s of stepList) {
    const k = dayKey(s.at)
    const e = by.get(k) || { day: k, at: dayStart(s.at), noteAt: s.at, nim: 0, count: 0, pool: s.pool ?? null }
    e.nim += s.nim
    e.count += 1
    if (s.at >= e.noteAt) { e.noteAt = s.at; e.pool = s.pool ?? null } // the day's latest note sets the time and pool
    by.set(k, e)
  }
  return [...by.values()].filter((e) => e.nim >= STEP_MIN).sort((a, b) => b.at - a.at)
}

// The hero's measured-period line. The value is the SUM OF THE STEPS inside the period (steps are never negative and
// never made from a drop), so a drop inside the period never makes it read low (and without a drop it is unchanged).
//   in7:   a noted point sits at the start of the 7 day window (the latest point at least 7 days old is no more than 9
//          days old); value = the steps after that point.
//   since: otherwise, from the first noted point; value = every step.
// Hidden (null) with one point or when the measured growth would be under 0.01 (never a negative, never 0).
export function periodLine(points = [], now = Date.now()) {
  if (points.length <= 1) return null
  const stepList = steps(points)
  const older = points.filter((p) => p.at <= now - 7 * DAY)
  const candidate = older[older.length - 1]
  if (candidate && candidate.at >= now - 9 * DAY) {
    const nim = stepList.filter((s) => s.at > candidate.at).reduce((a, s) => a + s.nim, 0)
    return nim >= STEP_MIN ? { kind: 'in7', nim } : null
  }
  const first = points[0]
  const nim = stepList.reduce((a, s) => a + s.nim, 0)
  return nim >= STEP_MIN ? { kind: 'since', nim, date: first.at } : null
}

// The Home "+X NIM earned since your last visit" growth: this launch's earned total minus the figure noted before this
// launch wrote its own note (earnedAtLaunch). It is a real rise, so it shows once on a launch where the total grew, and
// is gone next launch unless it grew again. Returns 0 (no line) on a first launch (no previous figure), when earned is
// unknown, or on a drop (never negative). Pair with showEarned() (lib/greeting.js) for the 0.01 NIM threshold.
export function launchGrowth(earned, previous) {
  const e = Number(earned)
  if (earned == null || !Number.isFinite(e) || previous == null || !Number.isFinite(Number(previous))) return 0
  const g = Math.round((e - Number(previous)) * 1e6) / 1e6 // rounded so 0.03 - 0.02 still counts as 0.01
  return g > 0 ? g : 0
}

// Data for the "Adding up" chart. Returns raw { at, earned } nodes (the component scales them with x0/x1/yMax):
//   dashed:   { from:{at:since,earned:0}, to:first point } or null (a new user, or the 30 d range)
//   segments: solid runs, the last ending at { at: now, earned: total }
export function chartSeries(points = [], { since, total = 0, now = Date.now(), range = 'all' } = {}) {
  const t = Math.max(0, Number(total) || 0)
  const s = toMs(since) // milliseconds, so x0 and the dashed origin are numbers (an ISO string gave NaN before)
  const x0 = range === '30d' ? now - 30 * DAY : (s ?? (points[0]?.at ?? now))
  const x1 = now
  const used = range === '30d' ? points.filter((p) => p.at >= x0) : points
  const yMax = Math.max(t, ...used.map((p) => p.earned), STEP_MIN)
  const segs = segments(used).map((run) => run.map((p) => ({ at: p.at, earned: p.earned })))
  const today = { at: now, earned: t }
  if (segs.length === 0) segs.push([today])
  else { const last = segs[segs.length - 1]; if (now > last[last.length - 1].at) last.push(today) }
  let dashed = null
  if (range !== '30d') {
    const first = points[0]
    const newUser = !first || (first.earned < STEP_MIN && first.at - (s ?? first.at) < HOUR)
    if (!newUser) dashed = { from: { at: s ?? first.at, earned: 0 }, to: { at: first.at, earned: first.earned } }
  }
  return { x0, x1, yMax, dashed, segments: segs }
}

// The points the "Adding up" chart can answer when touched (v1.10.2): the dashed origin (earned 0, no plus sign), every
// noted point in range, and today's end (the lib/earned.js total, which chartSeries already appended to the last
// segment). On the dashed part only its two ends are in this set, so a touch between them snaps to the nearer end and
// nothing is interpolated. After a drop both segments' points are here (the gap between them has nothing of its own to
// read). Pure: derived from a chartSeries() result, oldest first.
export function readablePoints(cs) {
  const out = []
  if (cs && cs.dashed) out.push({ at: cs.dashed.from.at, earned: cs.dashed.from.earned, origin: true })
  for (const seg of (cs && cs.segments) || []) for (const p of seg) out.push({ at: p.at, earned: p.earned })
  return out.sort((a, b) => a.at - b.at)
}

// The readable point nearest a target instant. x maps linearly to time on the chart (sx is linear in `at`), so nearest
// in time is nearest in x. Ties keep the earlier point. Returns null when there is nothing to read.
export function nearestRead(readable = [], atTarget) {
  let best = null
  for (const r of readable) if (best === null || Math.abs(r.at - atTarget) < Math.abs(best.at - atTarget)) best = r
  return best
}

// The weekly recap's pool line (v1.10.2 part 2): the growth the log can vouch for across a calendar week
// [weekStart, weekEnd). Pure, no storage. Two ways to measure it, else null:
//   covered: a note sits no more than 24 h before the week began AND at least one note is inside the week. The figure is
//            the last note of the week minus that note just before it. -> { nim, sinceAt: null } (po_recap).
//   part:    no such note just before, but two or more notes inside the week. The figure is the last note of the week
//            minus the first note of the week. -> { nim, sinceAt: firstNote.at } (po_recap_since, weekday of sinceAt).
// Null (no line) when: neither way has enough notes; a drop (a decrease) falls inside the measured span (unstaking, not
// a reward); or the figure is under 0.01 NIM. A week on hold or under a pool switch writes no reliable note, so it has
// nothing to measure and lands here naturally. Never a full-week figure Dibs did not measure.
export function weekGrowth(points = [], weekStart, weekEnd) {
  if (!Array.isArray(points) || weekStart == null || weekEnd == null) return null
  const inWeek = points.filter((p) => p.at >= weekStart && p.at < weekEnd)
  const before = points.filter((p) => p.at < weekStart)
  const baseline = before.length ? before[before.length - 1] : null
  let span, fromEarned, sinceAt
  if (baseline && baseline.at >= weekStart - 24 * HOUR && inWeek.length >= 1) {
    span = [baseline, ...inWeek]; fromEarned = baseline.earned; sinceAt = null
  } else if (inWeek.length >= 2) {
    span = inWeek; fromEarned = inWeek[0].earned; sinceAt = inWeek[0].at
  } else return null
  for (let i = 1; i < span.length; i++) if (span[i].earned < span[i - 1].earned - 1e-9) return null // a drop in the span
  const nim = Math.round((span[span.length - 1].earned - fromEarned) * 1e6) / 1e6
  return nim >= STEP_MIN ? { nim, sinceAt } : null
}

// --- Demo: a sample log derived from the live earned total, so it is always consistent with the hero (total is ALWAYS
// lib/earned.js) and demo shows the same screens as a real wallet. About three weeks, a visit most days, one drop-free
// line, pool Garuda Pool. With no earnings yet, a single zero point (the page then shows its first/no-stake state). ---
const DEMO_DAYS = [0, 1, 2, 4, 5, 6, 8, 9, 11, 12, 13, 15, 16, 18, 19, 21, 22, 23]
export function demoEarnLog(total, now = Date.now()) {
  const t = Math.max(0, Number(total) || 0)
  const base = dayStart(now)
  const since = base - 24 * DAY
  if (t < STEP_MIN) return { since, points: [{ at: now, earned: 0, pool: 'Garuda Pool' }] }
  const n = DEMO_DAYS.length
  const points = DEMO_DAYS.map((d, i) => ({
    at: base - (23 - d) * DAY + 10 * HOUR, // about 10:00 local each day
    earned: Math.round(t * ((i + 1) / n) * 100) / 100, // a monotonic ramp to the total, drop-free
    pool: 'Garuda Pool',
  }))
  return { since, points }
}

// --- Storage (guarded like the rest of the app) ---
const readAll = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {} } catch { return {} } }

export function readLog(address) {
  if (!address) return null
  const e = readAll()[address]
  return e && Array.isArray(e.points) ? e : null
}
function writeLog(address, log) {
  try { const all = readAll(); all[address] = log; localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* private mode */ }
}
export function clearLog(address) {
  try { const all = readAll(); if (address in all) { delete all[address]; localStorage.setItem(KEY, JSON.stringify(all)) } } catch { /* ignore */ }
}

const notify = () => { try { window.dispatchEvent(new Event('dibs:earnlog')) } catch { /* no window in tests */ } }

// The earned figure last noted BEFORE this launch wrote its own note, per address, captured once per launch. The Home
// line (launchGrowth) compares this launch's earned to it, so "+X since your last visit" shows only on a launch where
// the total actually grew. Same idea as previousEarned (lib/lastVisit.js): when there is no log yet, fall back to
// dibs.lastEarned, the very figure addPoint would seed day one from, so the first launch still reads a real previous.
let launchEarned = {}
function markLaunchEarned(address) {
  if (!address || address in launchEarned) return // once per launch, before the first write replaces the last point
  const pts = readLog(address)?.points || []
  const prev = pts.length ? pts[pts.length - 1].earned : (previousEarned()?.value ?? null)
  launchEarned[address] = Number.isFinite(Number(prev)) ? Number(prev) : null
}
export const earnedAtLaunch = (address) => (address && address in launchEarned ? launchEarned[address] : null)
export function _resetLaunch() { launchEarned = {} } // test helper: a new launch

// Note a visit from the same read that calls recordEarned (App.jsx). Reliable = earned is a number, no stake gap, no
// pool switch under way, nothing settling (settling already makes earned null). Nothing is noted otherwise.
export function noteVisit(address, { earned, since, pool = null, reliable = true, now = Date.now() } = {}) {
  if (!address || !reliable || earned == null || !Number.isFinite(Number(earned)) || !since) return readLog(address)
  markLaunchEarned(address) // remember the previously noted earned, once per launch, before this write (Home line)
  const log = readLog(address)
  const prev = log ? null : previousEarned() // seed from dibs.lastEarned only on day one
  const next = addPoint(log, { at: now, earned: Number(earned), pool }, { since, prev })
  writeLog(address, next)
  notify()
  return next
}

// Screens: the stored log, re-read when a visit is noted. Demo builds its sample separately (demoEarnLog).
export function useEarnLog(address) {
  const [log, setLog] = useState(() => readLog(address))
  useEffect(() => {
    setLog(readLog(address))
    const on = () => setLog(readLog(address))
    window.addEventListener('dibs:earnlog', on)
    return () => window.removeEventListener('dibs:earnlog', on)
  }, [address])
  return log
}
