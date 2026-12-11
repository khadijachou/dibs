// Welcome-back banner for a half-finished card unlock (E11). Pure: it reads only the chain state the Goal screen
// already has (getUnlockState, whose state maps to lib/unlock.js DONE) plus a few flags, and returns what the banner
// shows, or null. Never a withdraw ("Get my NIM back") unlock. The step count comes from the chain, never from saved
// flags alone: the goal may list steps the chain has already rolled back, so DONE[state] is the truth.
import { DONE } from './unlock.js'

// The sub line for each resumable state. 'waiting' also has a _plain variant when no release time is known.
const SUB = { ready: 'err_UNL_RESUME_sub_ready', remove: 'err_UNL_RESUME_sub_remove', pay: 'err_UNL_RESUME_sub' }

// goal        the goal (status, unlockMode, unlockSteps)
// chain       the getUnlockState result ({ state }), or null/undefined when the chain could not be read
// releaseTime the hero clock's release time, already formatted (readyTimeText); null before it is known
// stepThisSession  a step was sent or confirmed in this launch (session flag): the banner stays down
// dismissed   the user closed the banner for this goal this launch
export function resumeBanner({ goal, chain, releaseTime = null, stepThisSession = false, dismissed = false } = {}) {
  if (!goal) return null
  // Card unlock only, and only while it is under way: a withdraw unlock shows nothing here.
  if (goal.status !== 'unlocking' && goal.status !== 'ready') return null
  if (goal.unlockMode === 'withdraw') return null
  if (stepThisSession || dismissed) return null
  // A fresh unlock with nothing tapped yet shows nothing.
  if (!(goal.unlockSteps || []).length) return null
  // The chain could not be read, or it is not one of the four resumable states (e.g. 'stake'): say nothing.
  const state = chain?.state
  if (state !== 'waiting' && !SUB[state]) return null
  const done = DONE[state].length
  if (state === 'waiting') {
    return releaseTime
      ? { done, total: 3, subKey: 'err_UNL_RESUME_sub_wait', vars: { time: releaseTime } }
      : { done, total: 3, subKey: 'err_UNL_RESUME_sub_wait_plain', vars: {} }
  }
  return { done, total: 3, subKey: SUB[state], vars: {} }
}
