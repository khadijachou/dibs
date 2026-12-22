// Startup timings (2.1.3): ms from app start to each milestone, for Copy diagnostics. Numbers only, never an address,
// balance, name or code. performance.now() is ms since the page loaded, i.e. since the app started. The last 3 launches
// are kept in localStorage (dibs.startup). Guarded so a private-mode storage or a missing performance clock never throws.
const KEY = 'dibs.startup'
// The order they are shown in; the first value wins (a later deposit's balance read never overwrites the launch figure).
export const FIELDS = ['splashShown', 'splashGone', 'connect', 'address', 'balance', 'stakes', 'rate', 'homeFresh', 'catalog', 'friends']

let current = null // this launch's marks, in memory; re-import on reload starts a fresh launch
let idx = -1 // where this launch sits in the saved list

function load() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : [] } catch { return [] }
}
function save(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* private mode */ }
}

// Record a milestone once (first wins). `now` is injectable for tests; otherwise performance.now().
export function startupMark(name, now) {
  if (!FIELDS.includes(name)) return
  let t = now
  if (t == null) { try { t = performance.now() } catch { return } }
  if (!Number.isFinite(t)) return
  if (!current) current = {}
  if (current[name] != null) return
  current[name] = Math.round(t)
  let list = load()
  if (idx < 0) { list.push(current); if (list.length > 3) list = list.slice(-3); idx = list.length - 1 }
  else { if (idx >= list.length) idx = list.length - 1; list[idx] = current }
  save(list)
}

// The saved launches (oldest first), for buildDiagnostics. Never throws.
export function startupLaunches() { return load() }

// Tests only.
export function _resetStartup() { current = null; idx = -1 }
