// v1.11.1 "Start unlocking by {date}": a display-only reminder, read from the goal's own date and status alone.
// Unlocking takes 12 to 24 hours, so the card is only ready a day or so after the user starts. This works out the
// day to start by (the goal's date minus a short lead) and whether that day is still ahead, today, or past.
// Pure: no React, no SDK, no storage. Nothing here moves NIM or touches the chain.

export const SHOW_DAYS = 14 // the row shows once the goal's date is this many whole local days away or fewer
export const LEAD_DAYS = 2 // start this many calendar days before the goal's date, so the NIM is back in time

const DAY = 864e5

// The LOCAL calendar day of a goal's deadline, at midnight. A bare 'YYYY-MM-DD' is built from its parts (new Date of
// a date string is read as UTC and would land on the day before in a negative-offset zone). Anything longer is a
// timestamp (Plan stores addDays(days), a full UTC ISO string with the time of day kept): read its LOCAL day, the
// same day fmtDate shows, never the sliced UTC day. Never slice a timestamp.
export function localDate(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  const d = new Date(value)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

// The local calendar day a timestamp falls on, at midnight in the device's zone.
function midnightOf(ms) {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

// Whole local days from day a to day b, both snapped to local midnight. Math.round absorbs the 23 h / 25 h a DST
// change puts between two midnights, so the count never comes out half a day off.
function wholeDaysBetween(a, b) {
  return Math.round((midnightOf(b) - midnightOf(a)) / DAY)
}

// The goal's date, as a local calendar day at midnight.
function goalDateOf(goal) {
  return localDate(goal.deadline)
}

// The day to start unlocking by: the goal's date minus LEAD_DAYS calendar days, local (month rollover handled by
// the Date constructor).
export function startDay(goal) {
  const g = goalDateOf(goal)
  return new Date(g.getFullYear(), g.getMonth(), g.getDate() - LEAD_DAYS)
}

// null, or { state, date, goalDate, daysToBy }. Shown for a saving goal whose date is SHOW_DAYS whole local days
// away or fewer (also past its date, and at any progress including 100 %). Gift goals included: the giver unlocks.
export function startUnlockBy(goal, now = Date.now()) {
  if (!goal || goal.status !== 'saving') return null
  const goalDate = goalDateOf(goal)
  if (wholeDaysBetween(now, goalDate) > SHOW_DAYS) return null
  const date = startDay(goal)
  const daysToBy = wholeDaysBetween(now, date)
  const state = daysToBy > 0 ? 'by' : daysToBy === 0 ? 'today' : 'passed'
  return { state, date, goalDate, daysToBy }
}

// The start day for a goal that would be made today with Plan's `days`. Built from the same local arithmetic the
// goal would go through (addDays keeps the time of day, so the local day is now + days), so the Plan line and the
// Weekly plan card always land on the same date: step the local day by `days`, snap to local midnight, then take
// off LEAD_DAYS. Used by the Plan line, before any goal exists.
export function startDayForDays(days, now = Date.now()) {
  const d = new Date(now)
  d.setDate(d.getDate() + days) // the deadline instant, as Plan's addDays(days) builds it
  const g = new Date(d.getFullYear(), d.getMonth(), d.getDate()) // its local day at midnight (what localDate returns)
  return new Date(g.getFullYear(), g.getMonth(), g.getDate() - LEAD_DAYS)
}
