import { MIN_NEW_STAKER_NIM } from './config.js'
// The suggested first amount for a goal at 0 NIM: a small start (1,000 NIM, or the week's amount if smaller), never more
// than the wallet holds. Low wallet (cannot open a staker / empty): null, the card says how to top up.
export const SMALL_START = 1000
export function firstStartNim(balance, hasStaker, weekly) {
  const min = hasStaker ? 1 : MIN_NEW_STAKER_NIM
  const base = Math.max(min, Math.min(SMALL_START, weekly || SMALL_START))
  if (balance == null) return base
  if (balance >= base) return base
  if (balance >= min) return Math.floor(balance)
  return null
}
export const lowWallet = (balance, hasStaker) => balance != null && balance < (hasStaker ? 1 : MIN_NEW_STAKER_NIM)
export const notStarted = (goal, saved) => goal?.status === 'saving' && saved <= 0
