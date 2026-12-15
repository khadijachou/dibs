// Dib's one line on the Goal details screen (Dibs 2.0 part 8a): the weekly plan's status sentence, moved out of the
// plan card and into Dib's speech bubble. Pure, like lib/dibLine.js: it picks the pose and the i18n key + vars; the
// component (screens/Goal.jsx) calls t() and paints the {amount} and {date} parts coral. No chain, no storage, no
// network, so it runs under node --test.
//
// goalDibLine(goal, plan) -> { pose, key, vars } or null.
//   plan is planOf(goal) (lib/pace.js), the same view-model components/WeeklyPlan.jsx uses to build the sentence.
//   The sentence is picked exactly as WeeklyPlan does, so Dib says whatever the plan would have said.
//
// A Dib row shows only where the weekly plan shows a status sentence today, which is a saving goal (the plan card is
// hidden for unlocking, ready, redeemed and withdrawn). Those states return null: no row, never an empty bubble.
//   Pose: saving below 100 % = stash; a reached saving goal (100 %) = cheer.
export function goalDibLine(goal, plan) {
  if (!goal || !plan) return null
  // Only a saving goal has a weekly plan sentence (components/WeeklyPlan.jsx renders for saving alone). The spec's
  // cheer (unlocking) and wave (ready) poses are defensive: those states carry no plan sentence, so there is no row.
  if (goal.status !== 'saving') return null
  const { pace } = plan
  const kind = pace.kind
  // A reached saving goal (kind 'done') is the 100 % case: the plan reads "Plan complete in N deposits", Dib cheers.
  if (kind === 'done') {
    const n = (goal.deposits || []).filter((d) => !d.kind).length
    return { pose: 'cheer', key: n === 1 ? 'wp_done_one' : 'wp_done_other', vars: { n } }
  }
  if (kind === 'ahead') return { pose: 'stash', key: 'wp_nothing', vars: { date: pace.date } }
  if (kind === 'behind' || kind === 'late') return { pose: 'stash', key: 'wp_catch_line', vars: { amount: pace.amount, date: pace.date } }
  return { pose: 'stash', key: 'wp_next', vars: { amount: pace.amount, date: pace.date } }
}
