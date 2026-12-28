// One place for every call to Nimiq Pay. Screens never touch window.nimiq directly.
//
// Inside Nimiq Pay we use the real provider from @nimiq/mini-app-sdk.
// In a desktop browser (no provider) we fall back to a fake wallet ("demo mode")
// so screens can be built and tested without a phone.
import { init, NimiqProviderError, getHostLanguage, getHostNetwork, getHostFiat } from '@nimiq/mini-app-sdk'
import { simulated } from './errors.js'
import { config, toLuna, toNim } from './config.js'
import { createMockProvider } from './mockProvider.js'

let provider = null
let demo = false

export async function connect() {
  if (provider) return { provider, demo }
  try {
    provider = await init({ timeout: 3000 })
    demo = false
    if (config.rpcUrl && typeof provider.setRPCUrl === 'function') provider.setRPCUrl(config.rpcUrl)
  } catch {
    provider = createMockProvider()
    demo = true
  }
  return { provider, demo }
}

export const isDemo = () => demo

export const host = {
  language: () => getHostLanguage() || (navigator.language || 'en').slice(0, 2),
  network: () => (demo ? 'demo' : getHostNetwork() || 'mainnet'),
  fiat: () => getHostFiat() || 'USD',
}

// Turns any wallet error into { type, message, data } so screens can show it.
export function describeError(err) {
  if (NimiqProviderError.is(err)) return { type: err.type, message: err.message, data: err.data }
  if (err && err.error) return { type: err.error.type, message: err.error.message }
  return { type: 'UNKNOWN_ERROR', message: err?.message || String(err) }
}

// Nimiq Pay can share several accounts, and the first one is not always the funded one
// (seen on mainnet: NQ20... first with 0 NIM, the funded account second). Use the account
// with the highest balance; fall back to the first when no balance can be read.
export async function listAccountsWithBalance() {
  const accounts = await provider.listAccounts()
  if (!Array.isArray(accounts) || accounts.length === 0) throw new Error('No Nimiq account shared')
  sharedAddresses = accounts.slice()
  const out = []
  for (const address of accounts) {
    let nim = null
    try { nim = await getBalanceNim(address) } catch { /* older host */ }
    out.push({ address, nim })
  }
  return out
}

export async function getAccount() {
  const list = await listAccountsWithBalance()
  const funded = list.filter((a) => a.nim > 0).sort((a, b) => b.nim - a.nim)
  return (funded[0] || list[0]).address
}

// Waits for consensus first: before that, the host can answer 0 for a funded address.
export async function getBalanceNim(address) {
  if (!demo && typeof provider.isConsensusEstablished === 'function') {
    for (let i = 0; i < 20; i++) {
      try { if (await provider.isConsensusEstablished()) break } catch { break }
      await new Promise((r) => setTimeout(r, 500))
    }
  }
  const luna = await provider.getBalance(address)
  return toNim(typeof luna === 'object' && luna !== null ? luna.balance ?? 0 : luna)
}

export async function getBlockNumber() {
  return provider.getBlockNumber()
}

// Staker read through the configured JSON-RPC endpoint (VITE_NIMIQ_RPC_URL; the SDK
// sends these calls straight to that URL, not through Nimiq Pay).
//
// Seen on mainnet (7 Nov): Nimiq Pay pays staking transactions from the funded address
// (NQ80...) but the staker belongs to the other shared address (NQ20...). So we read
// every shared address and merge what we find.
//
// readStaker: merged staker (balances summed, `address` = where it was found), or null
// when every address answers "No staker with address". Any other failure throws, so a
// caller never mistakes "can't read" for "no staker" before sending a transaction.
let sharedAddresses = []
const NO_STAKER = /no staker|not found/i

async function readStakerAt(address) {
  try {
    const res = await provider.request({ method: 'getStakerByAddress', params: [address] })
    const st = res?.data ?? res
    return st && typeof st === 'object' ? st : null
  } catch (e) {
    if (NO_STAKER.test(String(e?.message || ''))) return null
    throw e
  }
}

export async function readStaker(address) {
  if (demo) return provider.mockStaker(address)
  if (!config.rpcUrl) throw new Error('No RPC URL configured (VITE_NIMIQ_RPC_URL)')
  const addresses = [address, ...sharedAddresses.filter((a) => a !== address)]
  const found = []
  for (const a of addresses) {
    const st = await readStakerAt(a)
    if (st) found.push({ ...st, address: st.address || a })
  }
  if (!found.length) return null
  const sum = (k) => found.reduce((n, st) => n + Number(st[k] ?? 0), 0)
  return {
    ...found[0],
    balance: found.reduce((n, st) => n + Number(st.balance ?? st.activeBalance ?? 0), 0),
    inactiveBalance: sum('inactiveBalance'),
    retiredBalance: sum('retiredBalance'),
    stakers: found.map((st) => st.address),
  }
}

// Same read for display only: never throws, null when unknown.
export async function getStaker(address) {
  try { return await readStaker(address) } catch { return null }
}

// The addresses Nimiq Pay shared this launch (set by listAccountsWithBalance at start). Used to tell the user's own
// stake-adds from the pool's payouts (lib/payouts.js): a payout is never sent from one of these.
export const sharedAccounts = () => sharedAddresses.slice()

// Lists an address's transactions through the SAME endpoint that reads the staker (config.rpcUrl via provider.request).
// Signature confirmed on chain (v1.10 part 1b): getTransactionsByAddress takes [address, max, startAt] (startAt is the
// last hash of the previous page, for paging); the node returns its most recent `max` and wraps the array in { data }.
//
// NOTE: this does NOT surface a pool's payouts. The address index covers only an address's own sends and receives, not
// the AddStake transactions a pool sends to the staking contract to credit a staker. So on a real wallet lib/payouts.js
// does not call this (it stays available:false); in demo the mock provider serves the sample list through it. Throws
// when there is no endpoint, so a caller never mistakes "cannot read" for "no payouts".
export async function listStakerTransactions(address, max = 500, startAt = null) {
  if (!demo && !config.rpcUrl) throw new Error('No RPC URL configured (VITE_NIMIQ_RPC_URL)')
  const res = await provider.request({ method: 'getTransactionsByAddress', params: [address, max, startAt] })
  const txs = res?.data ?? res
  return Array.isArray(txs) ? txs : []
}

// Adds NIM to the user's own staker. First deposit creates the staker
// (100 NIM minimum), later deposits add to it.
export async function stakeNim({ nim, hasStaker, validator = config.defaultValidator || (demo ? 'NQ00 DEMO VALIDATOR' : '') }) {
  if (demo) simulated('deposit')
  const value = toLuna(nim)
  if (!hasStaker && !validator) throw new Error('No validator configured (VITE_DEFAULT_VALIDATOR)')
  const tx = await (hasStaker
    ? provider.sendStakeTransaction({ value })
    : provider.sendNewStakerTransaction({ delegation: validator, value }))
  if (demo) simulated('deposit-sent')
  return tx
}

// Unlock is three protocol steps. These are the raw sends, no checks: the app goes through
// lib/unlockFlow.js (sendUnlockStep re-reads the chain and refuses an early Retire or Remove).
// Only the Lab calls these directly, to test the chain's own refusals.
const sim = (fn) => (...a) => { if (demo) simulated('unlock'); return fn(...a) }
export const unlock = {
  deactivate: sim((newActiveNim) => provider.sendSetActiveStakeTransaction({ newActiveBalance: toLuna(newActiveNim) })),
  retire: sim((nim) => provider.sendRetireStakeTransaction({ retireStake: toLuna(nim) })),
  remove: sim((nim) => provider.sendRemoveStakeTransaction({ value: toLuna(nim) })),
}

// Switches the staker's delegation to a new validator. Step 2 of Switch pool (v1.9): after the release, lib/switchFlow.js
// sends this with reactivateAllStake true to move the whole stake to the new pool and set it active again.
// reactivateAllStake true keeps the stake earning after the reporting window; false leaves it inactive until the user
// reactivates it. switchFlow validates newDelegation against the checked pools list before calling this. The demo wallet
// implements it in lib/mockProvider.js (it refuses before the release, like the chain).
export async function updateStaker({ newDelegation, reactivateAllStake }) {
  if (typeof provider?.sendUpdateStakerTransaction !== 'function') throw new Error('sendUpdateStakerTransaction is not available in demo mode')
  return provider.sendUpdateStakerTransaction({ newDelegation, reactivateAllStake })
}

// A hash is not a success: a tx can be included and still fail (9 Nov: Retire before the release, fee 0).
// Polls getTransactionByHash until the tx shows with its executionResult.
// 'ok' | 'refused' (included, executionResult false) | 'unknown' (not seen within maxMs) | 'cancelled'.
export async function txOutcome(hash, { everyMs = 5000, maxMs = 120_000, isCancelled } = {}) {
  if (!hash) return 'unknown'
  const end = Date.now() + maxMs
  for (;;) {
    if (isCancelled?.()) return 'cancelled'
    try {
      const res = await provider.request({ method: 'getTransactionByHash', params: [hash] })
      const tx = res?.data ?? res
      if (tx && typeof tx === 'object' && 'executionResult' in tx) return tx.executionResult ? 'ok' : 'refused'
    } catch { /* not included yet, or an RPC hiccup: ask again */ }
    if (Date.now() + everyMs > end) return 'unknown'
    await new Promise((r) => setTimeout(r, everyMs))
  }
}

// Chip in to a friend's goal (v2.2 Together): a basic payment with data straight to the friend's wallet. Like every
// money call it goes through Nimiq Pay's own confirmation and is never retried after an unknown outcome (the caller,
// lib/chipIn.js, locks on TRANSACTION_OUTCOME_UNKNOWN). value is converted to luna like the other sends; data is the
// on-chain tag dibs:ci:<ref> (<= 64 bytes, no personal data). Simulated in demo mode like deposit and pay.
export async function sendChipIn({ recipient, nim, ref }) {
  if (demo) simulated('chip')
  return provider.sendBasicTransactionWithData({ recipient, value: toLuna(nim), data: `dibs:ci:${ref}` })
}

// A basic transaction's data as text. A node returns recipientData as hex, so decode hex to a UTF-8 string; anything
// that is not even-length hex (an older host, or already text) is returned unchanged. Missing data reads as ''.
function decodeTxData(d) {
  const s = typeof d === 'string' ? d : ''
  if (s && s.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(s)) {
    try {
      const bytes = new Uint8Array(s.length / 2)
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16)
      return new TextDecoder().decode(bytes)
    } catch { /* not valid UTF-8: fall through */ }
  }
  return s
}

// Reads a transaction by hash from the chain for the chip-in checks (lib/chipIn.js checkChipTx). Polls like txOutcome
// until the tx shows with its executionResult. Returns { status: 'ok' | 'refused' | 'unknown', recipient, sender,
// valueNim, data }: 'ok' when it executed, 'refused' when it was included but refused, 'unknown' when not seen in time.
// txOutcome is left unchanged; this is the richer read the chip-in flow needs (recipient, sender, value, data).
export async function readTx(hash, { everyMs = 5000, maxMs = 120_000, isCancelled } = {}) {
  const none = { status: 'unknown', recipient: null, sender: null, valueNim: null, data: null }
  if (!hash) return none
  const end = Date.now() + maxMs
  for (;;) {
    if (isCancelled?.()) return none
    try {
      const res = await provider.request({ method: 'getTransactionByHash', params: [hash] })
      const tx = res?.data ?? res
      if (tx && typeof tx === 'object' && 'executionResult' in tx) {
        return {
          status: tx.executionResult ? 'ok' : 'refused',
          recipient: tx.to ?? null,
          sender: tx.from ?? null,
          valueNim: tx.value != null ? toNim(tx.value) : null,
          data: decodeTxData(tx.recipientData),
        }
      }
    } catch { /* not included yet, or an RPC hiccup: ask again */ }
    if (Date.now() + everyMs > end) return none
    await new Promise((r) => setTimeout(r, everyMs))
  }
}

// Spendable NIM over every shared address (the funded HTLC address changes over time). null when unreadable.
export async function walletNim() {
  const list = await listAccountsWithBalance()
  if (list.some((a) => a.nim == null)) return null
  return list.reduce((s, a) => s + a.nim, 0)
}

// Pays a fixed-amount BOLT11 invoice. The user picks NIM or USDT in Nimiq Pay.
// Never retry after TRANSACTION_OUTCOME_UNKNOWN (see SDK README).
export async function payInvoice(invoice) {
  if (demo) simulated('pay')
  return provider.payLightningInvoice({ invoice: invoice.trim() })
}

export async function signMessage(message) {
  return provider.sign(message)
}
