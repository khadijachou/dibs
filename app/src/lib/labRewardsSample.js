// Lab-only sample inputs for the Rewards page (v1.10 part 2b). Each sample is a full `view` for
// screens/PoolRewards.jsx RewardsScreen, so the page can be seen in every state without a wallet that has earned
// anything. Reachable only from the Lab (screens/Lab.jsx), which is itself gated to demo / VITE_LAB=1. Nothing here
// touches storage or the chain, and nothing a real or demo wallet shows outside the Lab changes.
const DAY = 864e5
const HOUR = 36e5
const r2 = (n) => Math.round(n * 100) / 100
const startOfDay = (now) => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }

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
  earned: 0, since: startOfDay(now) - 40 * DAY, hasGap: false, inGoals: 20000, earnState: 'earning',
  hasStaker: true, points: [], switching: false, switchPool: null, switchAt: null, nextAt: now + 5 * HOUR,
  isGaruda: true, poolHours: null, poolName: 'Garuda Pool', byGoalRows: [], byGoalCount: 0,
})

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

export const SAMPLES = [
  {
    id: 'three-weeks', label: 'Three weeks (in 7 days)',
    build: (now) => ({ ...base(now), earned: 2400, points: ramp(now, 21, 800, 2400, 'Garuda Pool', [17, 11, 5]), byGoalRows: goals3(2400), byGoalCount: 3 }),
  },
  {
    id: 'day-of-update', label: 'Day of the update (since)',
    // An existing user on the day of the update: the previous visit (two days earlier, seeded from dibs.lastEarned)
    // and today's read.
    build: (now) => ({ ...base(now), earned: 2345, since: startOfDay(now) - 25 * DAY, points: [{ at: startOfDay(now) - 2 * DAY + 10 * HOUR, earned: 2300, pool: 'Garuda Pool' }, { at: now - 60_000, earned: 2345, pool: 'Garuda Pool' }], byGoalRows: goals3(2345), byGoalCount: 3 }),
  },
  {
    id: 'new-saver', label: 'New saver (no dashed)',
    build: (now) => { const s = startOfDay(now) - 5 * DAY + 10 * HOUR; return { ...base(now), earned: 3.4, inGoals: 300, since: s, points: [{ at: s, earned: 0, pool: 'Garuda Pool' }, { at: now - 2 * DAY, earned: 1.1, pool: 'Garuda Pool' }, { at: now - 60_000, earned: 3.4, pool: 'Garuda Pool' }], byGoalRows: [{ id: 'netflix', g: G.netflix, nim: 3.4 }], byGoalCount: 1 } },
  },
  {
    id: 'with-drop', label: 'With a drop (two segments)',
    build: (now) => ({ ...base(now), earned: 1200, since: startOfDay(now) - 20 * DAY, points: dropPoints(now), byGoalRows: goals3(1200), byGoalCount: 3 }),
  },
  {
    id: '30-days', label: '30 days and more (range control)',
    build: (now) => ({ ...base(now), earned: 3000, since: startOfDay(now) - 45 * DAY, points: ramp(now, 35, 500, 3000, 'Garuda Pool', [30, 24, 17, 9, 3]), byGoalRows: goals3(3000), byGoalCount: 3 }),
  },
  {
    id: 'another-pool', label: 'Another pool (Siam, hours)',
    build: (now) => ({ ...base(now), earned: 2400, nextAt: null, isGaruda: false, poolHours: 3, poolName: 'Siam Pool', points: ramp(now, 21, 800, 2400, 'Siam Pool', [17, 11, 5]), byGoalRows: goals3(2400), byGoalCount: 3 }),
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
]
