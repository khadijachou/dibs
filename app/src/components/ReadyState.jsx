import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { listGoals } from '../lib/goals.js'
import { findItem, catalogLoaded } from '../lib/catalog.js'
import { useCatalogReady } from '../lib/useCatalog.js'
import { walletNim } from '../lib/nimiq.js'
import { fmtNim } from '../lib/format.js'
import { freeNimOf, hasReadyState, readyState } from '../lib/readyState.js'

// Spendable NIM over every shared address, read at most every 15 s for all the ready goals on screen. Read only.
let cache = { at: 0, promise: null }
export function readWallet() {
  if (!cache.promise || Date.now() - cache.at > 15_000) {
    cache = { at: Date.now(), promise: walletNim().catch(() => null) }
  }
  return cache.promise
}

// The ready state of a goal (status 'ready', or unlocking for its card), or null for any other goal. Until the wallet
// is read (or when it cannot be), the header balance stands in for it. Welcome back uses readyFor below.
export function useReady(goal) {
  const { address, balance, prices } = useApp()
  const { loaded } = useCatalogReady() // re-render when the catalogue lands (2.1.3: it loads after Home is fresh)
  const isReady = hasReadyState(goal)
  const [wallet, setWallet] = useState(null)
  useEffect(() => {
    if (!isReady) return undefined
    let live = true
    readWallet().then((n) => { if (live && n != null) setWallet(n) })
    return () => { live = false }
  }, [isReady, balance])
  // Before the catalogue is loaded, findItem cannot give today's price: show no ready state (the goal keeps its normal
  // saving-style display from its own stored data), never a guess. The ready box fills in the moment the catalogue lands.
  if (!isReady || !loaded) return null
  const free = freeNimOf(wallet ?? balance ?? 0, listGoals(address))
  return readyState(goal, findItem(goal.itemId), prices, free)
}

// Outside a hook (Welcome back): the same ready state from a wallet already read. wallet null: the header balance;
// both unknown: null for a goal that needs more NIM (never a guess), the state for a covered one.
export function readyFor(goal, { goals, prices, wallet, balance }) {
  if (!hasReadyState(goal) || !catalogLoaded()) return null // no ready state from a missing item while the catalogue loads
  const known = wallet ?? balance
  const rs = readyState(goal, findItem(goal.itemId), prices, freeNimOf(known ?? 0, goals))
  return known == null && rs.kind !== 'covered' ? null : rs
}

// The box under a ready goal's ring. compact: the one-line version on the Home card.
export function ReadyBox({ rs, compact = false }) {
  const { t, lang } = useApp()
  const v = { saved: fmtNim(rs.saved, lang), gap: fmtNim(rs.gap, lang), free: fmtNim(rs.free, lang), add: fmtNim(rs.toAdd, lang), toAdd: fmtNim(rs.toAdd, lang) }
  const key = `${compact ? 'ready_home_' : 'ready_box_'}${rs.kind}`
  const text = t(key, v) + (!compact && rs.kind !== 'covered' && rs.estimated ? ` ${t('ready_estimate')}` : '')
  return <div className={`ready-box ready-${rs.kind}${compact ? ' compact' : ''}`} role="status">{text}</div>
}
