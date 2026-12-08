// Pure view-model for the Weekly plan card (components/WeeklyPlan.jsx), v1.11. Display only: every number comes from
// planOf(goal) (lib/pace.js); this file only derives the week-dot states, the "weeks left" count and the pace tone.
// No SDK and no storage, so node --test can load it. Nothing here writes anything or talks to the chain.

// Each week's dot for the numbered view (<= 12 weeks), in plan order:
//   state 'covered' a saved week (mint with a check), 'current' this week not covered yet (coral ring),
//         'last' the final week not covered yet (butter outline), 'plain' a future or passed-but-uncovered week.
//   current: this is the current week (its number is shown in bold).
//   connectorAfter: the connector to the next dot is covered (mint) because the next week is covered too.
// A week is covered when the NIM saved covers it (weeksDone from planOf): one large deposit ticks several weeks.
// No "missed", no cross, no red: a passed week that is not covered is a plain empty dot, like a future week.
export function weekDots({ totalWeeks, weeksDone, weekIdx }) {
  const out = []
  for (let i = 0; i < totalWeeks; i++) {
    let state = 'plain'
    if (i < weeksDone) state = 'covered'
    else if (i === weekIdx) state = 'current'
    else if (i === totalWeeks - 1) state = 'last'
    out.push({ week: i + 1, state, current: i === weekIdx, connectorAfter: i + 1 < weeksDone })
  }
  return out
}

// Weeks still to save to reach the full price = the number of empty dots. Matches the dots exactly.
export const weeksToGo = ({ totalWeeks, weeksDone }) => Math.max(0, totalWeeks - weeksDone)

// Colour of the flag fact and the sentence dot from planOf's pace kind. Never red: on track / ahead / done are mint,
// one or more weeks behind (behind / late) is butter.
export const paceTone = (kind) => (kind === 'behind' || kind === 'late' ? 'butter' : 'mint')

// The plan is complete (100%).
export const isComplete = (kind) => kind === 'done'

// One or more weeks to catch up (the flag reads "{n} weeks to catch up", the buttons may show).
export const isCatchUp = (kind) => kind === 'behind' || kind === 'late'
