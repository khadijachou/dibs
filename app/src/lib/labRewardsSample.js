// Lab-only sample inputs for the Rewards page (v1.10 part 2b). Each sample is a full `view` for
// screens/PoolRewards.jsx RewardsScreen, so the page can be seen in every state without a wallet that has earned
// anything. Reachable only from the Lab (screens/Lab.jsx), which is itself gated to demo / VITE_LAB=1. Nothing here
// touches storage or the chain, and nothing a real or demo wallet shows outside the Lab changes.
import { CHECKED } from './pools.js'
const DAY = 864e5
const HOUR = 36e5
const r2 = (n) => Math.round(n * 100) / 100
const startOfDay = (now) => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }
// A pool's payout hours, taken from lib/pools.js by name, exactly as the real page reads them from the chosen pool's
// entry (never a made-up number). Garuda is the default and uses its next-reward clock instead, so poolHours stays null.
const poolHoursOf = (name) => CHECKED.find((p) => p.name === name)?.hours ?? null
// `since` is an ISO string on a real wallet (lib/profileStats.js). Every sample passes it exactly that way, so the Lab
// shows what a phone shows (a number used to work only by accident, and hid the empty-chart bug on a real wallet).
const toISO = (ms) => new Date(ms).toISOString()

// Sample goal objects, named through the app's own goal-name helper with the language (brand + short plan label), so
// a By-goal row reads the same way (and in the same language) as a real goal card.
const G = {
  netflix: { brandKey: 'netflix', brandName: 'Netflix', itemName: 'Netflix', itemDetail: 'Netflix 1M' },
  steam: { brandKey: 'steam', brandName: 'Steam', itemName: 'Steam', itemDetail: 'Steam 50 USD', usd: 50 },
  playstation: { brandKey: 'playstation', brandName: 'PlayStation', itemName: 'PlayStation', itemDetail: 'PlayStation 25 USD', usd: 25 },
}

// A ramp of points, about one a day (a few days skipped), earned rising from `fromE` to `toE`.
function ramp(now, days, fromE, toE, pool = 'Garuda Pool', skip = []) {
  const base = startOfDay(now)
  const kept = []
  for (let d = days; d >= 0; d--) if (!skip.includes(d)) kept.push(d)
  return kept.map((d, i) => {
    const at = Math.min(now - 60_000, base - d * DAY + 10 * HOUR)
    const frac = kept.length > 1 ? i / (kept.length - 1) : 1
    return { at, earned: r2(fromE + (toE - fromE) * frac), pool }
  })
}

const goals3 = (total) => [
  { id: 'netflix', g: G.netflix, nim: r2(total * 0.5) },
  { id: 'steam', g: G.steam, nim: r2(total * 0.33) },
  { id: 'playstation', g: G.playstation, nim: r2(total * 0.17) },
]

const base = (now) => ({
  earned: 0, since: toISO(startOfDay(now) - 40 * DAY), hasGap: false, inGoals: 20000, earnState: 'earning',
  hasStaker: true, points: [], switching: false, switchPool: null, switchAt: null, nextAt: now + 5 * HOUR,
  isGaruda: true, poolHours: null, poolName: 'Garuda Pool', byGoalRows: [], byGoalCount: 0,
})

// The grow-badge record a wallet with this earned total would hold (sprout 10, orchard 100, forest 1,000, canopy
// 10,000), so the Reward badges card and the badge sheet show the same earned/locked state the hero's total implies.
// A sample may set its own `badges` to override; finalize() fills the rest and defaults goals to none.
function growBadges(earned, now) {
  const at = toISO(startOfDay(now) - DAY)
  const rec = {}
  for (const [id, nim] of [['sprout', 10], ['orchard', 100], ['forest', 1000], ['canopy', 10000]]) {
    if (Number(earned) >= nim) rec[id] = { at, goalId: null }
  }
  return rec
}
const finalize = (v, now) => ({ goals: [], ...v, badges: v.badges ?? growBadges(v.earned, now) })

// A drop series: up to 1500, down to 900, back up to 1200 (two solid segments).
function dropPoints(now) {
  const base0 = startOfDay(now)
  const at = (d) => base0 - d * DAY + 10 * HOUR
  return [
    { at: at(14), earned: 0, pool: 'Garuda Pool' }, { at: at(12), earned: 400, pool: 'Garuda Pool' },
    { at: at(10), earned: 800, pool: 'Garuda Pool' }, { at: at(8), earned: 1100, pool: 'Garuda Pool' },
    { at: at(6), earned: 1400, pool: 'Garuda Pool' }, { at: at(4), earned: 1500, pool: 'Garuda Pool' },
    { at: at(3), earned: 900, pool: 'Garuda Pool' }, { at: at(1), earned: 1050, pool: 'Garuda Pool' },
    { at: Math.min(now - 60_000, at(0)), earned: 1200, pool: 'Garuda Pool' },
  ]
}

// A full bundle for the real History / Home / Goal screens (lib/labSample.js): the three-weeks log, the earned summary
// (byGoal), and sample goals with deposits and a bought card, so the reward rows, the Home line and the goal line all
// show. Lab only.
export function threeWeeksBundle(now) {
  const iso = (d, h = 9) => new Date(startOfDay(now) - d * DAY + h * HOUR).toISOString()
  const since = toISO(startOfDay(now) - 40 * DAY)
  const log = { since, points: ramp(now, 21, 800, 2400, 'Garuda Pool', [17, 11, 5]) }
  const mk = (id, brandKey, brandName, itemName, itemDetail, usd, target, deposits, extra = {}) => ({
    id, itemId: id, itemName, itemDetail, usd, faceValue: usd, region: null, currency: null, worksWith: null,
    targetNim: target, deadline: new Date(now + 45 * DAY).toISOString(), brandKey, brandName, logo: null,
    nimUsdAtCreate: 0.0003, deposits, unlockSteps: [], status: 'saving', payment: null, createdAt: iso(21), updatedAt: iso(21), ...extra,
  })
  const goals = [
    mk('g-netflix', 'netflix', 'Netflix', 'Netflix', 'Netflix 1M', 30, 12000, [{ at: iso(20, 9), nim: 7000, tx: 'sampletxn1' }, { at: iso(4, 19), nim: 3000, tx: 'sampletxn2' }]),
    mk('g-steam', 'steam', 'Steam', 'Steam', 'Steam 50 USD', 50, 8000, [{ at: iso(18, 10), nim: 6600, tx: 'sampletxs1' }]),
    mk('g-ps', 'playstation', 'PlayStation', 'PlayStation', 'PlayStation 25 USD', 25, 4000, [{ at: iso(2, 11), nim: 3400, tx: 'sampletxp1' }]),
    mk('g-apple', 'apple', 'Apple', 'Apple', 'Apple 50 USD', 50, 5000, [{ at: iso(10, 8), nim: 5000, tx: 'sampletxa1' }], { status: 'redeemed', payment: { hash: 'samplepayhash', at: iso(1, 15), orderId: 'SAMPLE1' } }),
  ]
  const earned = { earned: 2400, byGoal: { 'g-netflix': 1200, 'g-steam': 792, 'g-ps': 408, 'g-apple': 0 }, state: 'earning', gap: null, inGoals: 20000, since }
  return { log, earned, goals }
}

// A bundle for the Home weekly recap's pool line (v1.10.2 part 2). Last week is [lastMon, thisMon). kind:
//   'covered': a note 12 h before the week, notes inside -> po_recap ("Your pool added +176 NIM").
//   'since':   no note just before, two notes inside from Thursday -> po_recap_since ("... since Thursday").
//   'drop':    a drop inside the span -> no pool line (the recap card still shows its deposit figure).
// Each has a counted deposit inside last week, so recap() returns data and the card shows. Lab only.
const weekStartMs = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime() }
export function recapBundle(now, kind = 'covered') {
  const thisMon = weekStartMs(now)
  const lastMon = weekStartMs(now - 7 * DAY)
  const since = toISO(lastMon - 30 * DAY)
  const pt = (ms, earned) => ({ at: ms, earned, pool: 'Garuda Pool' })
  let points
  if (kind === 'since') {
    points = [pt(lastMon + 3 * DAY + 10 * HOUR, 2000), pt(lastMon + 6 * DAY + 10 * HOUR, 2088), pt(Math.min(now - 60_000, thisMon + 2 * DAY), 2130)]
  } else if (kind === 'drop') {
    points = [pt(lastMon - 12 * HOUR, 1500), pt(lastMon + 2 * DAY + 10 * HOUR, 1600), pt(lastMon + 4 * DAY + 10 * HOUR, 1200), pt(lastMon + 6 * DAY + 10 * HOUR, 1300)]
  } else {
    points = [pt(lastMon - 12 * HOUR, 1000), pt(lastMon + 2 * DAY + 10 * HOUR, 1088), pt(lastMon + 5 * DAY + 10 * HOUR, 1176), pt(Math.min(now - 60_000, thisMon + 2 * DAY), 1210)]
  }
  const goal = {
    id: 'g-recap', itemId: 'netflix', itemName: 'Netflix', itemDetail: 'Netflix 1M', usd: 30, faceValue: 30,
    region: null, currency: null, worksWith: null, targetNim: 12000, deadline: toISO(now + 45 * DAY), brandKey: 'netflix',
    brandName: 'Netflix', logo: null, nimUsdAtCreate: 0.0003, status: 'saving', payment: null,
    createdAt: toISO(lastMon - 20 * DAY), updatedAt: toISO(now),
    deposits: [{ at: toISO(lastMon + 3 * DAY + 9 * HOUR), nim: 5000, tx: 'recaptx1' }],
  }
  const lastEarned = points[points.length - 1].earned
  return { log: { since, points }, earned: { earned: lastEarned, byGoal: { 'g-recap': lastEarned }, state: 'earning', gap: null, inGoals: 12000, since }, goals: [goal] }
}

const RAW = [
  {
    id: 'three-weeks', label: 'Three weeks (in 7 days)',
    build: (now) => ({ ...base(now), earned: 2400, points: ramp(now, 21, 800, 2400, 'Garuda Pool', [17, 11, 5]), byGoalRows: goals3(2400), byGoalCount: 3 }),
  },
  {
    id: 'all-four', label: 'All four earned (over 10,000)',
    build: (now) => ({ ...base(now), earned: 12500, since: toISO(startOfDay(now) - 60 * DAY), points: ramp(now, 45, 4000, 12500, 'Garuda Pool', [40, 33, 25, 17, 9, 3]), byGoalRows: goals3(12500), byGoalCount: 3 }),
  },
  {
    id: 'big-total', label: 'Big total, long pool name (share image)',
    // A seven-figure total with the longest checked pool name, to prove the share image fits both.
    build: (now) => ({ ...base(now), earned: 1234567, since: toISO(startOfDay(now) - 60 * DAY), nextAt: null, isGaruda: false, poolHours: poolHoursOf('nim.re Staking Pool'), poolName: 'nim.re Staking Pool', points: ramp(now, 45, 400000, 1234567, 'nim.re Staking Pool', [40, 33, 25, 17, 9, 3]), byGoalRows: goals3(1234567), byGoalCount: 3 }),
  },
  {
    id: 'day-of-update', label: 'Day of the update (since)',
    // An existing user on the day of the update: the previous visit (two days earlier, seeded from dibs.lastEarned)
    // and today's read.
    build: (now) => ({ ...base(now), earned: 2345, since: toISO(startOfDay(now) - 25 * DAY), points: [{ at: startOfDay(now) - 2 * DAY + 10 * HOUR, earned: 2300, pool: 'Garuda Pool' }, { at: now - 60_000, earned: 2345, pool: 'Garuda Pool' }], byGoalRows: goals3(2345), byGoalCount: 3 }),
  },
  {
    id: 'new-saver', label: 'New saver (no dashed)',
    build: (now) => { const s = startOfDay(now) - 5 * DAY + 10 * HOUR; return { ...base(now), earned: 3.4, inGoals: 300, since: toISO(s), points: [{ at: s, earned: 0, pool: 'Garuda Pool' }, { at: now - 2 * DAY, earned: 1.1, pool: 'Garuda Pool' }, { at: now - 60_000, earned: 3.4, pool: 'Garuda Pool' }], byGoalRows: [{ id: 'netflix', g: G.netflix, nim: 3.4 }], byGoalCount: 1 } },
  },
  {
    id: 'with-drop', label: 'With a drop (two segments)',
    build: (now) => ({ ...base(now), earned: 1200, since: toISO(startOfDay(now) - 20 * DAY), points: dropPoints(now), byGoalRows: goals3(1200), byGoalCount: 3 }),
  },
  {
    id: '30-days', label: '30 days and more (range control)',
    build: (now) => ({ ...base(now), earned: 3000, since: toISO(startOfDay(now) - 45 * DAY), points: ramp(now, 35, 500, 3000, 'Garuda Pool', [30, 24, 17, 9, 3]), byGoalRows: goals3(3000), byGoalCount: 3 }),
  },
  {
    id: 'another-pool', label: 'Another pool (Siam, hours)',
    build: (now) => ({ ...base(now), earned: 2400, nextAt: null, isGaruda: false, poolHours: poolHoursOf('Siam Pool'), poolName: 'Siam Pool', points: ramp(now, 21, 800, 2400, 'Siam Pool', [17, 11, 5]), byGoalRows: goals3(2400), byGoalCount: 3 }),
  },
  {
    id: 'switching', label: 'Switching',
    build: (now) => ({ ...base(now), earned: 2400, switching: true, switchPool: 'Mint Pool', switchAt: now + 20 * HOUR, points: ramp(now, 21, 800, 2400, 'Garuda Pool', [17, 11, 5]), byGoalRows: goals3(2400), byGoalCount: 3 }),
  },
  {
    id: 'partial', label: 'Partial',
    build: (now) => ({ ...base(now), earned: 2400, earnState: 'partial', points: ramp(now, 21, 800, 2400, 'Garuda Pool', [17, 11, 5]), byGoalRows: goals3(2400), byGoalCount: 3 }),
  },
  {
    id: 'stopped', label: 'Stopped',
    build: (now) => ({ ...base(now), earned: 2400, earnState: 'stopped', points: ramp(now, 21, 800, 2400, 'Garuda Pool', [17, 11, 5]), byGoalRows: goals3(2400), byGoalCount: 3 }),
  },
  {
    id: 'on-hold', label: 'On hold (stake gap)',
    build: (now) => ({ ...base(now), earned: 2400, hasGap: true, points: ramp(now, 21, 800, 2400, 'Garuda Pool', [17, 11, 5]), byGoalRows: goals3(2400), byGoalCount: 3 }),
  },
  {
    id: 'unknown', label: 'Earned unknown',
    build: (now) => ({ ...base(now), earned: null, points: ramp(now, 21, 800, 2400, 'Garuda Pool', [17, 11, 5]), byGoalRows: goals3(2400), byGoalCount: 3 }),
  },
  {
    id: 'first', label: 'First reward',
    build: (now) => ({ ...base(now), earned: 0, inGoals: 300, points: [], byGoalRows: [], byGoalCount: 0 }),
  },
  {
    id: 'no-stake', label: 'No stake yet',
    build: (now) => ({ ...base(now), earned: 0, inGoals: 0, hasStaker: false, points: [], byGoalRows: [], byGoalCount: 0 }),
  },
  {
    id: 'real-day-two', label: 'Real wallet, day two',
    // A real wallet two days in, exactly as a phone gives it: `since` an ISO string 25 days ago (lib/profileStats.js),
    // two points (yesterday and today), total 309, one goal (so no By goal section), pool Ritvars Staking. The chart
    // draws a dashed line from the start date up to yesterday's point, then a mint dot at today.
    build: (now) => ({
      ...base(now), earned: 309, since: toISO(startOfDay(now) - 25 * DAY), nextAt: null, isGaruda: false, poolHours: poolHoursOf('Ritvars Staking'),
      poolName: 'Ritvars Staking', inGoals: 2000,
      points: [{ at: now - 1 * DAY, earned: 300, pool: 'Ritvars Staking' }, { at: now - 60_000, earned: 309, pool: 'Ritvars Staking' }],
      byGoalRows: [{ id: 'netflix', g: G.netflix, nim: 309 }], byGoalCount: 1,
    }),
  },
  {
    id: 'three-days', label: 'Three days after a long dashed part',
    // A long dashed run (25 days), then three notes on three days in a row: the solid run spans about two days, wider
    // than the thin-bar threshold, so it draws as a short line with the dot on it (no bar, no sliver).
    build: (now) => ({
      ...base(now), earned: 309, since: toISO(startOfDay(now) - 25 * DAY), inGoals: 2000,
      points: [
        { at: startOfDay(now) - 2 * DAY + 10 * HOUR, earned: 260, pool: 'Garuda Pool' },
        { at: startOfDay(now) - 1 * DAY + 10 * HOUR, earned: 285, pool: 'Garuda Pool' },
        { at: now - 60_000, earned: 309, pool: 'Garuda Pool' },
      ],
      byGoalRows: [{ id: 'netflix', g: G.netflix, nim: 309 }], byGoalCount: 1,
    }),
  },
]

// Each sample's build result passes through finalize(), so every full-state sample carries a grow-badge record (and
// goals) consistent with its earned total, without repeating it in every entry.
export const SAMPLES = RAW.map((s) => ({ ...s, build: (now) => finalize(s.build(now), now) }))
