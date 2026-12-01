// The two chain sends of Switch pool (v1.9), around the pure rules in lib/poolSwitch.js. Like the unlock, every send
// re-reads the staker right before it and refuses (sends nothing) when the chain does not allow the step; the stored
// pointer (dibs.poolSwitch) is written only after step 1 lands on chain, and cleared only after step 2 lands and the
// re-read shows the new delegation active. The target address is always validated against the checked pools list (or
// the saved switch), never sent to an address read or typed from anywhere else.
import { getBlockNumber, isDemo, readStaker, txOutcome, unlock, updateStaker } from './nimiq.js'
import { listGoals } from './goals.js'
import { switchStore, switchState } from './poolSwitch.js'
import { checkedPool, isChecked, sameAddress } from './pools.js'
import { shortAddress } from './pace.js'
import { releaseBlockOf } from './release.js'

const n = (v) => Number(v ?? 0)
const hashOf = (tx) => (typeof tx === 'string' ? tx : tx?.hash || tx?.transactionHash || '')
const isCancel = (e) => e?.error?.type === 'PERMISSION_DENIED' || e?.type === 'PERMISSION_DENIED'
const activeOf = (st) => n(st?.balance ?? st?.activeBalance)

// A pool shown as { address, name }. A checked address keeps its baked name; any other is shortened.
export const poolOf = (address, name) => {
  if (!address) return { address: null, name: name || null }
  const checked = checkedPool(address)
  return { address, name: name || checked?.name || shortAddress(address) }
}

// The target is valid only if it is one of the checked pools, or an address already in the saved switch (so a user who
// stakes with a pool outside the five can still be moved back to it by "Stay with", and a saved target still finishes).
const validTarget = (to, saved) => {
  if (!to || !to.address) return false
  if (isChecked(to.address)) return true
  return Boolean(saved && (sameAddress(to.address, saved.from?.address) || sameAddress(to.address, saved.to?.address)))
}

// The reads and sends, injected so tests can stub the chain and the store without a browser.
const IO = {
  readStaker, getBlockNumber, listGoals, txOutcome,
  setActiveZero: () => unlock.deactivate(0), // step 1: sendSetActiveStakeTransaction({ newActiveBalance: 0 }), the unlock's first-step path
  update: (args) => updateStaker(args), // step 2: sendUpdateStakerTransaction
  getSaved: () => switchStore.get(),
  saveSwitch: (rec) => switchStore.set(rec),
  clearSwitch: () => switchStore.clear(),
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
}

// How long to wait for step 2 to show on a re-read: up to 6 reads, 5 s apart (~25 s). A tx that lands but is not yet
// visible on the first read is confirmed on a later one, not mistaken for a failure.
const CONFIRM_TRIES = 6
const CONFIRM_EVERY_MS = 5000

// Step 1: stop staking the whole stake, starting the wait. Refuses unless the state is idle, active > 0 and inactive 0.
// Saves dibs.poolSwitch only after the tx lands ('ok'); a refused or cancelled send saves nothing.
// Returns { ok: true, saved } or { ok: false, why } where why is target | read | state | cancelled | send | <outcome>.
export async function startSwitch({ to, address, io = IO }) {
  const saved0 = io.getSaved()
  if (!validTarget(to, saved0)) return { ok: false, why: 'target' }
  let st, block
  try { st = await io.readStaker(address); block = Number(await io.getBlockNumber()) } catch { return { ok: false, why: 'read' } }
  const state = switchState({ st, goals: io.listGoals(address), saved: saved0, block }).state
  if (state !== 'idle' || !(activeOf(st) > 0) || n(st?.inactiveBalance) !== 0) return { ok: false, why: 'state', state }
  const from = poolOf(st?.delegation, null)
  let hash
  try { hash = hashOf(await io.setActiveZero()) } catch (e) { return { ok: false, why: isCancel(e) ? 'cancelled' : 'send', error: e } }
  const outcome = await io.txOutcome(hash)
  if (outcome !== 'ok') return { ok: false, why: outcome } // refused | unknown | cancelled: nothing saved
  // Only now, on 'ok', re-read for inactiveFrom and save the pointer (target name and address saved, so it can finish
  // even if the pools list is later down).
  let st2
  try { st2 = await io.readStaker(address) } catch { st2 = st }
  const rec = {
    from,
    to: poolOf(to.address, to.name),
    inactiveFrom: Number(st2?.inactiveFrom) || null,
    startedAt: io.now(),
  }
  io.saveSwitch(rec)
  return { ok: true, saved: rec }
}

// Step 2: move the delegation to `to` and reactivate the whole stake. Used to finish the saved switch, for "Stay with
// {old pool}" (to = the old pool) and for recovery (to = the picked pool). Refuses unless the release has passed,
// active 0 and inactive > 0; never sends before the release and never retries on its own. Clears the pointer only after
// the tx lands and the re-read confirms the new delegation is active. Returns { ok, to, stayed } or { ok:false, why }.
export async function finishSwitch({ to, address, io = IO }) {
  const saved = io.getSaved()
  if (!validTarget(to, saved)) return { ok: false, why: 'target' }
  let st, block
  try { st = await io.readStaker(address); block = Number(await io.getBlockNumber()) } catch { return { ok: false, why: 'read' } }
  const from = Number(st?.inactiveFrom)
  const demo = io.demo != null ? io.demo : isDemo()
  const released = from > 0 ? block > 0 && block >= releaseBlockOf(from) : demo
  if (!released || activeOf(st) !== 0 || !(n(st?.inactiveBalance) > 0)) return { ok: false, why: 'state' }
  let hash
  try { hash = hashOf(await io.update({ newDelegation: to.address, reactivateAllStake: true })) }
  catch (e) { return { ok: false, why: isCancel(e) ? 'cancelled' : 'send', error: e } }
  const outcome = await io.txOutcome(hash)
  if (outcome !== 'ok') return { ok: false, why: outcome } // refused | unknown: keep the Ready card, "Not yet"
  // The tx landed. Re-read until the new delegation is active and inactive is 0, so a tx that is not yet visible on the
  // first read is not mistaken for a failure. Only then clear the pointer and report success; otherwise keep the
  // pointer and report 'unconfirmed' (the UI shows "Checking", the controller's done state clears it on the next load).
  const tries = io.confirmTries ?? CONFIRM_TRIES
  for (let i = 0; i < tries; i++) {
    let st2
    try { st2 = await io.readStaker(address) } catch { st2 = null }
    if (st2 && sameAddress(st2.delegation, to.address) && n(st2.inactiveBalance) === 0 && activeOf(st2) > 0) {
      io.clearSwitch()
      return { ok: true, to: poolOf(to.address, to.name), stayed: Boolean(saved && sameAddress(to.address, saved.from?.address)) }
    }
    if (i < tries - 1) await io.sleep(CONFIRM_EVERY_MS)
  }
  return { ok: false, why: 'unconfirmed' }
}

export { IO as switchIO }
