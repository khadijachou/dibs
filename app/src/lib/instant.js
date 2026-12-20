// v2.1 "Get it now" (instant buy): the two pure checks the Card sheet needs. No storage, no network, no React, so
// `npm test` runs them. The record itself lives in the goal ledger (lib/goals.js createInstant, kind: 'instant').
import { rankGoals } from './goalOrder.js'
import { savedNim, isSavingGoal } from './goals.js'

export { isSavingGoal }

// Can the wallet pay for this card now? Same rule as the spec: the free wallet balance (spendable NIM, staked NIM
// excluded, App.jsx getBalanceNim) is at least the card's NIM at today's rate (the value chip's own valueNim).
export function covers(balanceNim, valueNim) {
  const b = Number(balanceNim)
  const v = Number(valueNim)
  return Number.isFinite(b) && Number.isFinite(v) && v > 0 && b >= v
}

// NIM sitting in the wallet that still counts toward a saving goal, and that goal. A ready goal's saved NIM was
// unstaked (Remove) and now waits in the wallet, reserved for its own card (lib/readyState.js freeNimOf). Spending it
// on an instant buy would leave that goal short. The goal named is the first by Savings order (rankGoals), so a warning
// with several ready goals points at the one the user sees first. { nim, goal }: nim 0 and goal null when none.
export function countedInWallet(goals = [], balance = null) {
  const ready = rankGoals(goals).filter((g) => g.status === 'ready')
  const goal = ready[0] || null
  const nim = goal ? Math.max(0, Math.floor(savedNim(goal))) : 0
  return { nim, goal }
}

// Should the "counts toward a goal" warning open before Redeem? Only when the card is covered AND paying it would dip
// into NIM a ready goal still counts (the free balance, once that goal's waiting NIM is set aside, no longer covers it).
export function needsWarning(goals = [], balance = null, valueNim = null) {
  if (!covers(balance, valueNim)) return false
  const { nim, goal } = countedInWallet(goals, balance)
  return goal != null && nim > 0 && Number(balance) - nim < Number(valueNim)
}
