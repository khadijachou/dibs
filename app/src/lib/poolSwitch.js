// Switch pool (v1.9). The user moves their whole stake from one checked pool to another in two approvals:
//   step 1  sendSetActiveStakeTransaction({ newActiveBalance: 0 })   stops staking the whole stake (starts the wait)
//   step 2  updateStaker({ newDelegation: to, reactivateAllStake: true })  after the release: new pool, all active again
// Between the two the stake is inactive and earns nothing, exactly like the unlock's wait, and every money action is
// paused so a deposit or an unlock can never race the switch. lib/switchFlow.js does the reads and the sends around the
// pure rules here; the screens read switchState to know what to show. Pure: switchState takes `saved` in, it never reads
// storage, so `npm test` runs it. The one impure part is the stored pointer (switchStore), guarded like lib/pools.js.
import { releaseBlockOf } from './release.js'
import { sameAddress } from './pools.js'

const KEY = 'dibs.poolSwitch' // { from: {address,name}, to: {address,name}, inactiveFrom, startedAt }
const n = (v) => Number(v ?? 0)

// Why a switch cannot be started right now (the `blocked` state's reason).
export const BLOCK_GOAL = 'goal_unlock' // a goal is in an unlock: one release at a time
export const BLOCK_OUTSIDE = 'outside_unlock' // NIM is inactive that no Dibs unlock explains (unstaked in Nimiq Pay)

// The states, as the spec's table. recovering-wait is the spec's "Moving card without a pool name".
export const PAUSING = new Set(['moving', 'ready', 'recovering', 'recovering-wait'])

// The stored switch, re-validated: a plausible { from, to, inactiveFrom } or null. The stored value is untrusted input.
export const switchStore = {
  get() {
    try {
      const v = JSON.parse(window.localStorage.getItem(KEY))
      if (!v || typeof v !== 'object') return null
      if (!v.to || !v.to.address) return null
      return v
    } catch { return null }
  },
  set(v) { try { window.localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* storage blocked */ } },
  clear() { try { window.localStorage.removeItem(KEY) } catch { /* ignore */ } },
}

// switchState({ st, goals, saved, block, demo, now }) -> { state, reason?, saved?, inactiveFrom? }:
//   st     the merged staker (readStaker), null when there is none
//   goals  the goal ledger (listGoals): a goal with status 'unlocking' blocks a new switch
//   saved  the stored switch (switchStore.get()), passed in so this stays pure and testable
//   block  current block height, for the release check (same as the unlock: block >= releaseBlockOf(inactiveFrom))
//   demo   the demo wallet's own stake has no inactiveFrom and releases at once (as unlockStateOf treats it)
// Precedence: a saved switch wins (done / ready / moving), then recovery, then the blocks, then idle.
export function switchState({ st, goals = [], saved = null, block = null, demo = false, now = Date.now() } = {}) { // eslint-disable-line no-unused-vars
  const active = n(st?.balance ?? st?.activeBalance)
  const inactive = n(st?.inactiveBalance)
  const retired = n(st?.retiredBalance)
  const chainFrom = Number(st?.inactiveFrom)
  const goalUnlocking = (Array.isArray(goals) ? goals : []).some((g) => g?.status === 'unlocking')
  // Released once the block passes the release (same check as the unlock). No inactiveFrom means the demo wallet's own
  // stake, which releases at once; on mainnet inactive NIM always carries an inactiveFrom.
  const released = (f) => (f > 0 ? Number(block) > 0 && Number(block) >= releaseBlockOf(f) : demo)

  if (saved && saved.to?.address) {
    // Step 2 already landed (delegation moved, the whole stake active again): the pointer is only waiting to be cleared.
    if (st?.delegation && sameAddress(st.delegation, saved.to.address) && active > 0 && inactive === 0 && retired === 0) {
      return { state: 'done', saved }
    }
    const from = Number(saved.inactiveFrom) || chainFrom
    if (released(from)) return { state: 'ready', saved }
    return { state: 'moving', saved }
  }

  if (goalUnlocking) return { state: 'blocked', reason: BLOCK_GOAL }

  // Recovery: nothing saved, the whole stake is inactive, active 0, nothing retired, no goal unlocking (step 1 landed
  // but the saved pointer was lost: another phone, cleared storage). Ready to finish once the release has passed.
  if (active === 0 && inactive > 0 && retired === 0) {
    return released(chainFrom) ? { state: 'recovering', inactiveFrom: chainFrom } : { state: 'recovering-wait', inactiveFrom: chainFrom }
  }

  // Any other inactive or retired NIM is an unlock Dibs did not start (unstaked in Nimiq Pay): block until it is released.
  if (inactive > 0 || retired > 0) return { state: 'blocked', reason: BLOCK_OUTSIDE, inactiveFrom: chainFrom }

  return { state: 'idle' }
}

// During moving, ready and recovering (and recovering-wait), the money actions pause: Add NIM, every unlock step, Keep
// in wallet, Put back in staking, Get my NIM back and the first step of a purchase. Takes the state string or the object.
export const pausedActions = (state) => PAUSING.has(typeof state === 'string' ? state : state?.state)

// True while a switch is under way (the stake checks must report no gap and no finished unlock). Same set as pausedActions.
export const isSwitching = pausedActions

// A cheap synchronous gate for the flow screens (Add, Unlock): a saved switch means moving or ready, when every money
// action is paused. Returns the saved switch or null. Recovery (no saved pointer) is handled by the Savings/Home banner.
export const savedSwitchNow = () => switchStore.get()
