// Instant Home (Dibs 2.0 part 13b): a tiny display snapshot of the last Home with fresh data, so a same-day second
// launch can paint Home at once instead of the splash, while start() refreshes in the background. The snapshot is
// DISPLAY ONLY: it never feeds a money action, and it is shown faded (never as if fresh) until the refresh lands.
//
// It holds only four numbers plus a timestamp: the balance, the NIM->fiat rate, the earned figure and the weeks dot
// count. Goals are NOT copied here: they are read from their usual store (dibs.goals). Nothing here is an address,
// a code, an email or a key.
const KEY = 'dibs.homeSnap'

// The start of the local day for a timestamp (midnight), so "written today" is a local-date comparison.
function localDayStart(ms) {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

// Save the current Home numbers. Only writes a full, finite set (a partial read never overwrites a good snapshot).
export function writeSnap({ balance, fiatRate, earned, weeks, at }) {
  const nums = [balance, fiatRate, earned, weeks, at]
  if (!nums.every((n) => Number.isFinite(n))) return // null/undefined/non-number never overwrites a good snapshot
  try {
    localStorage.setItem(KEY, JSON.stringify({
      balance: Number(balance), fiatRate: Number(fiatRate), earned: Number(earned), weeks: Number(weeks), at: Number(at),
    }))
  } catch { /* private mode */ }
}

// The snapshot when it was written today (local date) and is valid JSON with finite numbers; else null.
export function readSnap(now = Date.now()) {
  let raw
  try { raw = JSON.parse(localStorage.getItem(KEY)) } catch { return null }
  if (!raw || typeof raw !== 'object') return null
  const { balance, fiatRate, earned, weeks, at } = raw
  if (![balance, fiatRate, earned, weeks, at].every((n) => Number.isFinite(n))) return null
  if (localDayStart(at) !== localDayStart(now)) return null
  return { balance: Number(balance), fiatRate: Number(fiatRate), earned: Number(earned), weeks: Number(weeks), at: Number(at) }
}

// Instant Home is allowed only for an onboarded user with a snapshot written today.
export function useInstantHome({ onboarded, now = Date.now() }) {
  return Boolean(onboarded) && readSnap(now) != null
}

// Test helper.
export function _clearSnap() { try { localStorage.removeItem(KEY) } catch { /* ignore */ } }
