// Pure logic behind the chunky display components (components/chunky.jsx). Kept here, away from JSX, so it runs
// under `node --test src/lib/*.test.js` with no DOM. Display only: no chain, no storage, no network.

// The app's milestone marks on a goal's path: quarters, with the gift at 100.
export const MILESTONES = [25, 50, 75, 100]

// The four states of a milestone node, left to right, from a percent (0..100):
//   passed - the goal is at or past this mark (coral, white tick)
//   next   - the first mark not yet reached (coral outline, its % in coral)
//   later  - a mark still ahead (muted)
//   last   - the 100 mark, always the gift (butter), whatever the percent
// The 100 mark is 'last' even when it is also the next one to reach: it keeps the gift look.
export function milestoneNodes(percent, thresholds = MILESTONES) {
  const p = Number.isFinite(percent) ? percent : 0
  let nextTaken = false
  return thresholds.map((threshold) => {
    if (threshold >= 100) return { threshold, state: 'last' }
    if (p >= threshold) return { threshold, state: 'passed' }
    if (!nextTaken) { nextTaken = true; return { threshold, state: 'next' } }
    return { threshold, state: 'later' }
  })
}

// The class on a Chip: 'on' when it is the selected one (coral border and value), plain otherwise.
export function chipClass(selected) {
  return `chunk-chip${selected ? ' on' : ''}`
}
