// How long an order has been waiting for its code, and how often to re-read it. Pure, no browser imports, so
// `npm test` runs it in Node. Display only: the stage drives the Done notice, pollMs the read interval.
// The clock starts at the payment time (goal.payment.at), not when the Done screen opened, so a goal reopened
// late from History lands straight in the right stage.

const SLOW_MS = 2 * 60_000 // under 2 min: everything normal
const HELP_MS = 30 * 60_000 // from 30 min: offer the email

// paidAt: an ISO string, a ms number, or missing. Missing or unparsable reads as "just paid" (normal).
const paidMs = (paidAt) => {
  if (paidAt == null) return null
  const ms = typeof paidAt === 'number' ? paidAt : Date.parse(paidAt)
  return Number.isFinite(ms) ? ms : null
}

// 'normal' under 2 min after payment, 'slow' from 2 to under 30 min, 'help' from 30 min on.
export function orderStage(paidAt, now = Date.now()) {
  const at = paidMs(paidAt)
  if (at == null) return 'normal'
  const elapsed = now - at
  if (elapsed >= HELP_MS) return 'help'
  if (elapsed >= SLOW_MS) return 'slow'
  return 'normal'
}

// How long to wait before the next order read: 5 s in the first 2 min after payment, 30 s after.
export function pollMs(paidAt, now = Date.now()) {
  const at = paidMs(paidAt)
  if (at == null) return 5000
  return now - at < SLOW_MS ? 5000 : 30_000
}
