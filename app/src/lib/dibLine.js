// Dib's one line at the top of Home (Dibs 2.0 part 4b). Pure: it picks which i18n key fits the goal currently shown in
// the carousel and the percent to highlight; the component fills {brand} (and {name}) and calls t(). No chain, no
// storage, no network. Never a sad or guilt line: a goal at 0 % gets an invite, not a scolding.
import { progress, savedNim } from './goals.js'

// The goal's state for the line, from the ledger alone (same order as components/GoalStatus.jsx goalState, kept pure so
// it runs under node --test). The carousel only ever shows live goals, so bought / withdrawn never reach here.
function state(goal) {
  if (goal.status === 'ready') return 'ready'
  if (goal.status === 'unlocking') return 'unlocking'
  return savedNim(goal) >= goal.targetNim ? 'reached' : 'saving'
}

// dibLine(goal, name) -> { key, pct } (pct only for the percent lines), or null with no goal.
//   ready to unlock (100 % reached), unlocking or ready -> home_dib_ready
//   nothing saved yet                                   -> home_dib_start
//   otherwise, with a name -> home_dib_pct, without -> home_dib_pct_noname
export function dibLine(goal, name) {
  if (!goal) return null
  const st = state(goal)
  if (st === 'ready' || st === 'reached' || st === 'unlocking') return { key: 'home_dib_ready' }
  if (savedNim(goal) <= 0) return { key: 'home_dib_start' }
  return { key: name ? 'home_dib_pct' : 'home_dib_pct_noname', pct: Math.round(progress(goal) * 100) }
}
