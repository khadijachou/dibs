// Pure low-data helpers for the /admin stats dashboard (spec section 4). They return plain descriptors (class + text),
// never DOM, so they are unit-tested here AND injected verbatim into the page script (pages.js uses Function.toString on
// each, so the browser runs the exact same code these tests cover). Keep them self-contained: parameters and built-ins
// only, no module-scope references, or the injected copy would break.

// Change line under a KPI. cur/prev are this bucket and the one before; `word` is "week" or "month".
// Under 5 combined -> no comparison; otherwise + (mint) / - (muted, never red) / same. The minus is U+2212.
export function deltaText(cur, prev, unit, word) {
  unit = unit || ''
  if (typeof cur !== 'number' || typeof prev !== 'number' || !isFinite(cur) || !isFinite(prev) || cur + prev < 5) return { cls: 'low', text: 'Too few to compare' }
  const x = cur - prev
  if (x === 0) return { cls: 'flat', text: 'Same as last ' + word }
  if (x > 0) return { cls: 'up', text: '+' + x + unit + ' vs last ' + word }
  return { cls: 'dn', text: '−' + Math.abs(x) + unit + ' vs last ' + word }
}

// Percent KPI. Base under 10 shows "a of b" with a muted "too few for %"; a missing value shows "-" / "Not collected yet".
export function pctParts(a, b) {
  if (typeof a !== 'number' || typeof b !== 'number' || !isFinite(a) || !isFinite(b)) return { main: '–', small: 'Not collected yet' }
  if (b < 10) return { main: a + ' of ' + b, small: 'too few for %' }
  return { main: Math.round(a / b * 100) + '%', small: a + ' of ' + b }
}

// Funnel step share of the step before, hidden under 10.
export function funnelPct(v, prev) {
  if (typeof prev !== 'number' || prev < 10) return 'n<10'
  return Math.round(v / prev * 100) + '%'
}

// Median days to goal, formatted: one decimal under 10 days (so a real sub-day value like 0.4 is not flattened to a
// bare 0 by rounding), whole days from 10 up. null (too few reached goals) -> null, and the page shows the "–" state.
export function medianDaysText(v) {
  if (typeof v !== 'number' || !isFinite(v)) return null
  return v < 10 ? (Math.round(v * 10) / 10).toFixed(1) : String(Math.round(v))
}

// A retention cell. No one started that week -> muted "–" (nobody to retain, not a hidden count); 1 to 4 people ->
// dashed "n<5"; a week not over yet (w null) -> "·"; else a heat-shaded percent.
export function retentionCell(people, w) {
  if (typeof people !== 'number' || !isFinite(people) || people <= 0) return { cls: 'na', text: '–' }
  if (people < 5) return { cls: 'few', text: 'n<5' }
  if (w == null) return { cls: 'na', text: '·' }
  const p = Math.round(w / people * 100)
  return { cls: 'heat', text: p + '%', shade: (0.12 + p / 100 * 0.6).toFixed(2) }
}
