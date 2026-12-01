// Switch pool (v1.9), the screens around lib/switchFlow.js. One hook, useSwitchController, reads the chain and owns the
// sheet state; Savings and Home both mount it. Savings also puts the "Change" button in its Pool row (via onChange).
// Every money send goes through lib/switchFlow.js, which re-reads the chain and refuses an early or wrong step; nothing
// here sends without it. Display and orchestration only.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Icon, Notice, Sheet } from './ui.jsx'
import { getBlockNumber, isDemo, readStaker } from '../lib/nimiq.js'
import { listGoals } from '../lib/goals.js'
import { itemName } from '../lib/itemName.js'
import { switchState, switchStore, BLOCK_GOAL } from '../lib/poolSwitch.js'
import { startSwitch, finishSwitch } from '../lib/switchFlow.js'
import { loadPools } from '../lib/poolsApi.js'
import { checkedPool, currentPool, isChecked, sameAddress } from '../lib/pools.js'
import { poolName } from '../lib/pace.js'
import { releaseAtMs, releaseBlockOf } from '../lib/release.js'
import { readyTimeText } from './ReleaseClock.jsx'
import { SwitchPoolSheet } from './PoolPicker.jsx'
import { track } from '../lib/stats.js'

const n = (v) => Number(v ?? 0)

// The release wall-clock estimate from a staker read, or null (no inactiveFrom in demo, or nothing inactive).
function releaseAtOf(st, block) {
  const from = Number(st?.inactiveFrom)
  if (!(from > 0) || !(n(st?.inactiveBalance) > 0) || !(Number(block) > 0)) return null
  return releaseAtMs(from, Number(block))
}
const timeStr = (ms, lang) => (ms != null ? readyTimeText(ms, lang) : null)

// The one controller. Reads st, block, goals, the saved switch and the demo flag; recomputes on `nonce`. onReload lets the
// host (Savings) refresh its own figures after a send. Returns the banner card, the active sheet, and the Change entry.
export function useSwitchController({ address, onReload }) {
  const { t, lang, toast } = useApp()
  const [nonce, setNonce] = useState(0)
  const [read, setRead] = useState(null) // { st, block, sw } or null while loading / on a failed read
  const [pools, setPools] = useState(null)
  const [sheet, setSheet] = useState(null) // null | 'picker' | { kind:'before', to } | 'blocked' | 'recover'
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null) // an error line shown in the open sheet
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const reload = useCallback(() => { setNonce((x) => x + 1); onReload?.() }, [onReload])

  useEffect(() => {
    let live = true
    readStaker(address).then(async (st) => {
      let block = null
      try { block = Number(await getBlockNumber()) } catch { /* height unknown */ }
      if (!live) return
      const saved = switchStore.get()
      const sw = switchState({ st, goals: listGoals(address), saved, block, demo: isDemo() })
      // 'done': the chain already shows the new pool active but the pointer lingered (clear did not persist). Drop it.
      if (sw.state === 'done') { switchStore.clear(); setRead({ st, block, sw: switchState({ st, goals: listGoals(address), saved: null, block, demo: isDemo() }) }); return }
      setRead({ st, block, sw })
    }).catch(() => { if (live) setRead(null) })
    return () => { live = false }
  }, [address, nonce])

  // The pools list (cached for the session). Loaded once on mount so the "Change" button knows whether it can show
  // (hidden when the list cannot load), and reused for the picker and recovery.
  const ensurePools = useCallback(() => {
    if (pools) return Promise.resolve(pools)
    return loadPools().then((p) => { if (alive.current) setPools(p); return p }).catch(() => null)
  }, [pools])
  useEffect(() => { let live = true; loadPools().then((p) => { if (live) setPools(p) }).catch(() => { if (live) setPools(null) }); return () => { live = false } }, [])

  const sw = read?.sw || null
  const st = read?.st || null
  const block = read?.block ?? null
  const releaseAt = releaseAtOf(st, block)
  const saved = sw?.saved || null

  // --- actions ---
  const openChange = useCallback(() => {
    setErr(null)
    if (sw?.state === 'blocked') { setSheet('blocked'); return }
    ensurePools(); setSheet('picker')
  }, [sw?.state, ensurePools])

  const onPick = useCallback((pool) => { setErr(null); setSheet({ kind: 'before', to: { address: pool.address, name: pool.name } }) }, [])

  const doStart = useCallback(async (to) => {
    if (busy) return
    setBusy(true); setErr(null)
    const r = await startSwitch({ to, address })
    if (!alive.current) return
    setBusy(false)
    if (r.ok) { setSheet(null); track('pool_switch', { step: 'start' }); reload() }
    else if (r.why === 'cancelled') { /* sheet stays open, no error line: the user chose to cancel */ }
    else setErr('start')
  }, [busy, address, reload])

  const doFinish = useCallback(async (to, { stay = false } = {}) => {
    if (busy) return
    setBusy(true); setErr(null)
    const r = await finishSwitch({ to, address })
    if (!alive.current) return
    setBusy(false)
    if (r.ok) {
      setSheet(null)
      track('pool_switch', { step: r.stayed ? 'stayed' : 'finish' })
      toast(r.stayed ? t('sw_stayed', { pool: to.name }) : t('sw_done', { pool: to.name }))
      reload()
    } else if (r.why === 'cancelled') { /* nothing */ }
    else { setErr('finish'); reload() } // refused/unconfirmed: keep the Ready card, re-read
  }, [busy, address, reload, toast, t])

  // --- derived display ---
  const poolNameNow = poolName()
  const fromName = saved?.from?.name || poolNameNow
  const toName = saved?.to?.name || (checkedPool(saved?.to?.address)?.name) || ''
  const targetGone = saved && !isChecked(saved.to?.address)
  // The goal whose unlock ends last (one unlock at a time, so usually the single unlocking goal).
  const blockingGoal = sw?.reason === BLOCK_GOAL ? listGoals(address).find((g) => g.status === 'unlocking') : null

  // Change shows only once the pools list has loaded (hidden when it cannot), and only from idle or blocked (a saved
  // switch replaces it with the moving/ready banner). Blocked still shows it: tapping opens the Blocked sheet.
  const canChange = Array.isArray(pools) && pools.length >= 2 && (sw?.state === 'idle' || sw?.state === 'blocked')

  // Banner: the card shown at the top of Savings and Home (moving / ready / recovering). null otherwise.
  let banner = null
  if (sw?.state === 'moving') banner = <MovingCard pool={toName} releaseAt={releaseAt} lang={lang} />
  else if (sw?.state === 'ready') banner = <ReadyCard pool={toName} oldPool={fromName} gone={targetGone} busy={busy} err={err}
    onFinish={() => doFinish({ address: saved.to.address, name: toName })} onStay={() => doFinish({ address: saved.from.address, name: fromName }, { stay: true })} />
  else if (sw?.state === 'recovering') banner = <RecoverCard releaseAt={null} ready busy={busy} onPick={() => { ensurePools(); setSheet('recover') }} />
  else if (sw?.state === 'recovering-wait') banner = <RecoverCard releaseAt={releaseAt} lang={lang} />

  // Overlay: the active sheet.
  let overlay = null
  if (sheet === 'picker') overlay = <SwitchPoolSheet pools={pools} currentAddress={currentPool()} onClose={() => setSheet(null)} onPick={onPick} />
  else if (sheet?.kind === 'before') overlay = <BeforeStartSheet to={sheet.to} releaseAt={releaseAt} busy={busy} err={err} onClose={() => setSheet(null)} onGo={() => doStart(sheet.to)} />
  else if (sheet === 'blocked') overlay = <BlockedSheet blockingGoal={blockingGoal} releaseAt={releaseAt} onClose={() => setSheet(null)} />
  else if (sheet === 'recover') overlay = <SwitchPoolSheet pools={pools} currentAddress={null} title={t('sw_recover_title')} lead={t('sw_recover')} actionKey="sw_recover_use" onClose={() => setSheet(null)} onPick={(p) => doFinish({ address: p.address, name: p.name })} />

  return { sw, state: sw?.state || null, switching: ['moving', 'ready', 'recovering', 'recovering-wait'].includes(sw?.state), toName, loading: read == null, banner, overlay, onChange: openChange, canChange, poolName: poolNameNow }
}

// --- cards and sheets ---

function MovingCard({ pool, releaseAt, lang }) {
  const { t } = useApp()
  const time = timeStr(releaseAt, lang)
  return (
    <section className="card sw-card sw-moving">
      <div className="sw-head"><span className="sw-ic"><Icon name="tabStake" size={18} /></span><b>{t('sw_moving_title', { pool })}</b></div>
      <p>{time ? t('sw_moving_line', { pool, time }) : t('sw_moving_status')}</p>
      {time && <p className="small sw-sub">{t('sw_moving_wait', { time })}</p>}
    </section>
  )
}

function ReadyCard({ pool, oldPool, gone, busy, err, onFinish, onStay }) {
  const { t } = useApp()
  return (
    <section className="card sw-card sw-ready">
      <div className="sw-head"><span className="sw-ic coral"><Icon name="tabStake" size={18} /></span><b>{t('sw_ready_title', { pool })}</b></div>
      <p>{gone ? t('sw_gone', { pool: oldPool }) : t('sw_ready_line', { pool })}</p>
      {err && <p className="small sw-err">{t('sw_ready_not_yet')}</p>}
      {!gone && <button type="button" className="btn" disabled={busy} onClick={onFinish}>{t('sw_ready_go', { pool })}</button>}
      <button type="button" className="sw-link" disabled={busy} onClick={onStay}>{t('sw_stay', { pool: oldPool })}</button>
      {!gone && <p className="small sw-sub">{t('sw_ready_norush')}</p>}
    </section>
  )
}

function RecoverCard({ releaseAt, lang, ready, busy, onPick }) {
  const { t } = useApp()
  const time = timeStr(releaseAt, lang)
  return (
    <section className="card sw-card sw-ready">
      <div className="sw-head"><span className="sw-ic coral"><Icon name="tabStake" size={18} /></span><b>{t('sw_recover_title')}</b></div>
      <p>{ready ? t('sw_recover') : time ? t('sw_recover_wait', { time }) : t('sw_moving_status')}</p>
      {ready && <button type="button" className="btn" disabled={busy} onClick={onPick}>{t('sw_recover_pick')}</button>}
    </section>
  )
}

// Before you start: four rows, the estimate, the go button and a ghost "Not now".
function BeforeStartSheet({ to, releaseAt, busy, err, onClose, onGo }) {
  const { t, lang } = useApp()
  const time = timeStr(releaseAt, lang)
  const rows = [
    ['sw_start_r1_t', 'sw_start_r1_s'],
    ['sw_start_r2_t', 'sw_start_r2_s'],
    ['sw_start_r3_t', 'sw_start_r3_s'],
    ['sw_start_r4_t', 'sw_start_r4_s'],
  ]
  return (
    <Sheet title={t('sw_start_title')} onClose={onClose}>
      <p className="pool-lead">{t('sw_start_lead', { pool: to.name })}</p>
      <div className="sw-rows">
        {rows.map(([tk, sk], i) => (
          <div className="sw-row" key={tk}>
            <span className="sw-row-ic" aria-hidden="true">{i + 1}</span>
            <div><b>{t(tk)}</b><span>{t(sk, { pool: to.name })}</span></div>
          </div>
        ))}
      </div>
      {time && <p className="small sw-estimate">{t('sw_start_estimate', { time })}</p>}
      {err && <p className="small sw-err">{t('sw_start_failed')}</p>}
      <button type="button" className="btn tall gold" disabled={busy} onClick={onGo}>
        {t('sw_start_go')}<small>{t('sw_start_go_sub')}</small>
      </button>
      <button type="button" className="sw-link center" disabled={busy} onClick={onClose}>{t('sw_start_not_now')}</button>
    </Sheet>
  )
}

// Blocked: an unlock is waiting (names the goal) or NIM is being unstaked outside Dibs.
function BlockedSheet({ blockingGoal, releaseAt, onClose }) {
  const { t, lang, go } = useApp()
  const time = timeStr(releaseAt, lang) || ''
  return (
    <Sheet title={t('sw_blocked_title')} onClose={onClose}>
      {blockingGoal
        ? <>
            <p className="pool-lead">{t('sw_blocked_line', { goal: itemName(t, blockingGoal, { title: true }), time })}</p>
            <button type="button" className="btn tall" onClick={() => { onClose(); go('goal', { goalId: blockingGoal.id }) }}>{t('sw_blocked_open')}</button>
          </>
        : <p className="pool-lead">{t('sw_blocked_outside', { time })}</p>}
      <button type="button" className="sw-link center" onClick={onClose}>{t('sw_blocked_close')}</button>
    </Sheet>
  )
}

// A paused-action notice (clock icon, soft butter background): shown on Add, Unlock and other money screens during a
// switch. `which` picks the line. poolName names where the savings are moving.
export function SwitchPausedNotice({ which = 'other', pool }) {
  const { t } = useApp()
  const key = which === 'add' ? 'sw_pause_add' : which === 'unlock' ? 'sw_pause_unlock' : which === 'ready' ? 'sw_pause_ready' : 'sw_pause_other'
  return <Notice tone="wait" title={t('sw_moving_title', { pool })} sub={t(key, { pool })} />
}

// Home and Savings mount this for the banner + overlay. Home passes no onChange (it has no Pool row).
export function PoolSwitchBanner({ address, onReload }) {
  const { banner, overlay } = useSwitchController({ address, onReload })
  if (!banner && !overlay) return null
  return <>{banner}{overlay}</>
}
