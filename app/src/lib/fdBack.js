// Coming back to a goal that never got its first NIM (first deposit, spec section 3). On a Home show at least 1 day
// after the last visit, if the goal on the carousel is at 0 NIM and its line was not shown for that goal in the last
// 7 days, Dib's line becomes fd_dib_back. Pure decision below (tested on its own); the session latch, the last-visit
// read and the dibs.fd.back store live in the thin helpers.
import { previousEarned } from './lastVisit.js'
import { notStarted } from './firstStart.js'
import { savedNim } from './goals.js'

export const ONE_DAY = 24 * 60 * 60 * 1000
export const SEVEN_DAYS = 7 * ONE_DAY

// fdBackDue({ lastVisit, now, goalNotStarted, lastShownForGoal }) -> true when there is a last visit 1+ day before now,
// the goal is at 0 NIM, and its line was not shown in the last 7 days. lastVisit / lastShownForGoal are ms or null.
export function fdBackDue({ lastVisit, now, goalNotStarted, lastShownForGoal }) {
  if (!goalNotStarted) return false
  const v = Number(lastVisit)
  if (lastVisit == null || !Number.isFinite(v)) return false
  if (now - v < ONE_DAY) return false
  if (lastShownForGoal != null && now - Number(lastShownForGoal) < SEVEN_DAYS) return false
  return true
}

const KEY = 'dibs.fd.back'
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
const write = (m) => { try { localStorage.setItem(KEY, JSON.stringify(m)) } catch { /* storage blocked */ } }

// Drop entries for goals that no longer exist (called from Home with the live goal ids).
export function pruneFdBack(existingIds) {
  const set = new Set(existingIds || [])
  const store = read()
  let changed = false
  for (const id of Object.keys(store)) if (!set.has(id)) { delete store[id]; changed = true }
  if (changed) write(store)
}

// Session latch: reset on reload (a new session), so the coming-back line shows at most once per launch.
let SHOWN = false

// Decide for this Home mount and latch it: true when the coming-back line is due for this goal (and records the
// moment, so it does not return for that goal for 7 days). The caller still suppresses it when a Dib moment is queued
// or the holiday line owns the slot (those win).
export function takeFdBack(goal, now = Date.now()) {
  if (SHOWN || !goal) return false
  const store = read()
  const due = fdBackDue({
    lastVisit: previousEarned()?.at ?? null,
    now,
    goalNotStarted: notStarted(goal, savedNim(goal)),
    lastShownForGoal: store[goal.id] ?? null,
  })
  if (!due) return false
  SHOWN = true
  store[goal.id] = now
  write(store)
  return true
}

// Test helper: forget the session latch.
export function _resetFdBack() { SHOWN = false }
