// Welcome back on Home (Dibs 2.0 part 13b): the old launch pop-up is gone; instead, when the last visit was 3 or more
// days ago, Dib's first line this session is a short welcome back (wave pose), then it returns to the normal line.
// The decision is pure (tested on its own); the session latch and the last-visit read live in the thin helpers below.
import { previousEarned } from './lastVisit.js'

export const THREE_DAYS = 3 * 24 * 60 * 60 * 1000

// welcomeBack({ lastVisit, now, shownThisSession }) -> true when there is a last visit 3+ days before now and the
// welcome back has not been shown yet this session. lastVisit is a timestamp (ms) or null.
export function welcomeBack({ lastVisit, now, shownThisSession }) {
  if (shownThisSession) return false
  const v = Number(lastVisit)
  if (lastVisit == null || !Number.isFinite(v)) return false
  return now - v >= THREE_DAYS
}

// Session latch: reset on reload (a new session), so the welcome back shows at most once per launch.
let SHOWN = false

// Decide for this Home mount and latch it: returns true when the welcome back is due (and marks it shown so it never
// repeats this session). The caller still suppresses it when a Dib moment is queued (the moment wins).
export function takeWelcomeBack(now = Date.now()) {
  const lastVisit = previousEarned()?.at ?? null
  const due = welcomeBack({ lastVisit, now, shownThisSession: SHOWN })
  if (due) SHOWN = true
  return due
}

// Test helper: forget the session latch.
export function _resetWelcomeBack() { SHOWN = false }
