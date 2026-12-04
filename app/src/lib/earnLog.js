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
  if (log.since !== since) return { since, points: [p] }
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

// Data for the "Adding up" chart. Returns raw { at, earned } nodes (the component scales them with x0/x1/yMax):
//   dashed:   { from:{at:since,earned:0}, to:first point } or null (a new user, or the 30 d range)
//   segments: solid runs, the last ending at { at: now, earned: total }
export function chartSeries(points = [], { since, total = 0, now = Date.now(), range = 'all' } = {}) {
  const t = Math.max(0, Number(total) || 0)
  const x0 = range === '30d' ? now - 30 * DAY : (since ?? (points[0]?.at ?? now))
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
    const newUser = !first || (first.earned < STEP_MIN && first.at - (since ?? first.at) < HOUR)
    if (!newUser) dashed = { from: { at: since ?? first.at, earned: 0 }, to: { at: first.at, earned: first.earned } }
  }
  return { x0, x1, yMax, dashed, segments: segs }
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

// Note a visit from the same read that calls recordEarned (App.jsx). Reliable = earned is a number, no stake gap, no
// pool switch under way, nothing settling (settling already makes earned null). Nothing is noted otherwise.
export function noteVisit(address, { earned, since, pool = null, reliable = true, now = Date.now() } = {}) {
  if (!address || !reliable || earned == null || !Number.isFinite(Number(earned)) || !since) return readLog(address)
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
