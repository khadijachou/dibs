// Switch pool (v1.9), the screens around lib/switchFlow.js. useSwitchController reads the chain and owns the sheet
// state; Savings and Home both mount it. useSwitchGate is the lighter read other screens use to pause their own money
// actions (Add, Unlock, purchase, restake) from the chain, so recovery (nothing saved) pauses them too. Every money
// send goes through lib/switchFlow.js, which re-reads the chain and refuses an early or wrong step.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Icon, Notice, Sheet } from './ui.jsx'
import { getBlockNumber, isDemo, readStaker } from '../lib/nimiq.js'
import { listGoals } from '../lib/goals.js'
import { itemName } from '../lib/itemName.js'
import { switchState, switchStore, pausedActions, BLOCK_GOAL } from '../lib/poolSwitch.js'
import { startSwitch, finishSwitch } from '../lib/switchFlow.js'
import { loadPools, poolDownSeenToday, markPoolDownSeen } from '../lib/poolsApi.js'
import { checkedPool, currentPool, isChecked, sameAddress } from '../lib/pools.js'
import { poolName } from '../lib/pace.js'
import { releaseAtMs } from '../lib/release.js'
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
const poolNameOf = (saved) => saved?.to?.name || checkedPool(saved?.to?.address)?.name || ''

// Read the full switch state from the chain for this address, so every caller pauses the same way (moving, ready,
// recovering, recovering-wait all pause). The saved pointer is the value until the read answers, so a saved switch
// pauses instantly; recovery (nothing saved) pauses once the first read lands. Returns
// { state, paused, pool, releaseAt, blockingItem, loading }.
export function useSwitchGate(address) {
  const { t } = useApp()
  const [gate, setGate] = useState(() => {
    const saved = switchStore.get()
    return { state: saved ? 'moving' : 'idle', paused: Boolean(saved), pool: poolNameOf(saved), releaseAt: null, blockingItem: '', loading: true }
  })
  useEffect(() => {
    let live = true
    readStaker(address).then(async (st) => {
      let block = null
      try { block = Number(await getBlockNumber()) } catch { /* height unknown */ }
      if (!live) return
      const saved = switchStore.get()
      const sw = switchState({ st, goals: listGoals(address), saved, block, demo: isDemo() })
      const blocking = sw.reason === BLOCK_GOAL ? listGoals(address).find((g) => g.status === 'unlocking') : null
      setGate({ state: sw.state, paused: pausedActions(sw.state), pool: poolNameOf(saved), releaseAt: releaseAtOf(st, block), blockingItem: blocking ? itemName(t, blocking, { title: true }) : '', loading: false })
    }).catch(() => { if (live) setGate((g) => ({ ...g, loading: false })) })
    return () => { live = false }
  }, [address, t])
  return gate
}

// The one controller. Reads st, block, goals, the saved switch and the demo flag; recomputes on `nonce`. onReload lets
// the host (Savings) refresh its own figures after a send. Returns the banner card, the active sheet, and the Change entry.
export function useSwitchController({ address, onReload }) {
  const { t, lang, toast } = useApp()
  const [nonce, setNonce] = useState(0)
  const [read, setRead] = useState(null) // { st, block, sw } or null while loading / on a failed read
  const [pools, setPools] = useState(null)
  const [sheet, setSheet] = useState(null) // null | 'picker' | { kind:'before', to } | 'blocked' | 'recover'
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null) // 'start' | 'notyet' | 'checking': a line shown in the open sheet / Ready card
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
      // 'done': the chain already shows the new pool active but the pointer lingered (step 2 landed late). Drop it now.
      if (sw.state === 'done') { switchStore.clear(); setRead({ st, block, sw: switchState({ st, goals: listGoals(address), saved: null, block, demo: isDemo() }) }); setErr(null); return }
      setRead({ st, block, sw })
    }).catch(() => { if (live) setRead(null) })
    return () => { live = false }
  }, [address, nonce])

  // The pools list (cached for the session). Loaded once on mount so "Change" knows whether it can show.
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
    else if (r.why === 'cancelled') { /* sheet stays open, no error line */ }
    else setErr('start')
  }, [busy, address, reload])

  const doFinish = useCallback(async (to, { stay = false } = {}) => { // eslint-disable-line no-unused-vars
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
    else if (r.why === 'unconfirmed') { setErr('checking'); reload() } // landed but not visible yet: "Checking", the done state clears it next load
    else { setErr('notyet'); reload() } // refused before the release / wrong state: "Not yet", keep the Ready card
  }, [busy, address, reload, toast, t])

  const poolNameNow = poolName()
  const fromName = saved?.from?.name || poolNameNow
  const toName = poolNameOf(saved)
  const targetGone = saved && !isChecked(saved.to?.address)
  // Change is always offered while no switch is in progress, even if the live list failed to load (the picker then
  // lists the checked pools as "Status unknown", all pickable). It no longer depends on how many pools the service returned.
  const canChange = sw?.state === 'idle' || sw?.state === 'blocked'
  // The user's current pool's live status (only when it is one of the checked pools). "Not earning" is shown only when the
  // service confirms it is off (unlisted / not restaking / inactive), never when the status is merely unknown.
  const currentEntry = Array.isArray(pools) ? pools.find((p) => sameAddress(p.address, currentPool())) : null
  const poolDown = sw?.state === 'idle' && currentEntry?.status === 'off'
    ? { pool: poolNameNow, reason: currentEntry.reason } : null
  // The current pool's status for the Savings pool-fact row, gated the same way as poolDown (idle only): 'off' greys the
  // dot and drops the payout line; 'unknown' and active keep the green dot and the payout line.
  const poolStatus = sw?.state === 'idle' ? (currentEntry?.status || null) : null

  let banner = null
  if (sw?.state === 'moving') banner = <MovingCard pool={toName} releaseAt={releaseAt} lang={lang} />
  else if (sw?.state === 'ready') banner = <ReadyCard pool={toName} oldPool={fromName} gone={targetGone} busy={busy} err={err}
    onFinish={() => doFinish({ address: saved.to.address, name: toName })} onStay={() => doFinish({ address: saved.from.address, name: fromName }, { stay: true })} />
  else if (sw?.state === 'recovering') banner = <RecoverCard ready busy={busy} onPick={() => { ensurePools(); setSheet('recover') }} />
  else if (sw?.state === 'recovering-wait') banner = <RecoverCard releaseAt={releaseAt} lang={lang} />

  let overlay = null
  if (sheet === 'picker') overlay = <SwitchPoolSheet pools={pools} currentAddress={currentPool()} title={t('sw_pick_title')} onClose={() => setSheet(null)} onPick={onPick} />
  else if (sheet?.kind === 'before') overlay = <BeforeStartSheet to={sheet.to} releaseAt={releaseAt} busy={busy} err={err === 'start'} onClose={() => setSheet(null)} onGo={() => doStart(sheet.to)} />
  else if (sheet === 'blocked') overlay = <BlockedSheet item={read && sw?.reason === BLOCK_GOAL ? itemLabelOf(t, address) : ''} releaseAt={releaseAt} onClose={() => setSheet(null)} />
  else if (sheet === 'recover') overlay = <SwitchPoolSheet pools={pools} currentAddress={null} title={t('sw_recover')} lead={t('sw_recover_sub')} onClose={() => setSheet(null)} onPick={(p) => doFinish({ address: p.address, name: p.name })} />

  return { sw, state: sw?.state || null, switching: ['moving', 'ready', 'recovering', 'recovering-wait'].includes(sw?.state), toName, loading: read == null, banner, overlay, onChange: openChange, canChange, poolDown, poolStatus, poolName: poolNameNow }
}

const itemLabelOf = (t, address) => { const g = listGoals(address).find((x) => x.status === 'unlocking'); return g ? itemName(t, g, { title: true }) : '' }

// --- cards and sheets ---

function MovingCard({ pool, releaseAt, lang }) {
  const { t } = useApp()
  const time = timeStr(releaseAt, lang)
  return (
    <section className="card sw-card sw-moving">
      <div className="sw-head"><span className="sw-ic"><Icon name="tabStake" size={18} /></span><b>{t('sw_moving', { pool })}</b></div>
      <p>{time ? t('sw_moving_sub', { time }) : t('sw_status')}</p>
    </section>
  )
}

function ReadyCard({ pool, oldPool, gone, busy, err, onFinish, onStay }) {
  const { t } = useApp()
  return (
    <section className="card sw-card sw-ready">
      <div className="sw-head"><span className="sw-ic coral"><Icon name="tabStake" size={18} /></span><b>{gone ? t('sw_ready') : t('sw_ready')}</b></div>
      <p>{gone ? t('sw_gone', { pool: oldPool }) : t('sw_ready_sub', { pool })}</p>
      {err === 'checking' && <p className="small sw-sub">{t('sw_checking')}</p>}
      {err === 'notyet' && <p className="small sw-err">{t('sw_not_yet')}</p>}
      {!gone && <button type="button" className="btn" disabled={busy} onClick={onFinish}>{t('sw_finish', { pool })}</button>}
      <button type="button" className="sw-link" disabled={busy} onClick={onStay}>{t('sw_stay', { pool: oldPool })}</button>
      {!gone && <p className="small sw-sub">{t('sw_no_rush')}</p>}
    </section>
  )
}

function RecoverCard({ releaseAt, lang, ready, busy, onPick }) {
  const { t } = useApp()
  const time = timeStr(releaseAt, lang)
  return (
    <section className="card sw-card sw-ready">
      <div className="sw-head"><span className="sw-ic coral"><Icon name="tabStake" size={18} /></span><b>{t('sw_recover')}</b></div>
      <p>{ready ? t('sw_recover_sub') : time ? t('sw_recover_wait', { time }) : t('sw_status')}</p>
      {ready && <button type="button" className="btn" disabled={busy} onClick={onPick}>{t('sw_pick')}</button>}
    </section>
  )
}

// Before you move: the lead, four rows, the estimate, the go button and a ghost "Not now".
function BeforeStartSheet({ to, releaseAt, busy, err, onClose, onGo }) {
  const { t, lang } = useApp()
  const time = timeStr(releaseAt, lang)
  // Each row carries an icon in its soft butter tile (no numbers): two approvals (check), no rewards (clock = tabHistory),
  // all your staked NIM moves (savings = tabStake), your goals keep progress (tabGoals).
  const rows = [['sw_exp_1', 'sw_exp_1b', 'check'], ['sw_exp_2', 'sw_exp_2b', 'tabHistory'], ['sw_exp_3', 'sw_exp_3b', 'tabStake'], ['sw_exp_4', 'sw_exp_4b', 'tabGoals']]
  return (
    <Sheet title={t('sw_start_title')} onClose={onClose}>
      <p className="pool-lead">{t('sw_exp_lead')}</p>
      <div className="sw-rows">
        {rows.map(([tk, sk, ic]) => (
          <div className="sw-row" key={tk}>
            <span className="sw-row-ic" aria-hidden="true"><Icon name={ic} size={16} /></span>
            <div><b>{t(tk)}</b><span>{t(sk, { pool: to.name })}</span></div>
          </div>
        ))}
      </div>
      {time && <p className="small sw-estimate">{t('sw_exp_when', { time })}</p>}
      {err && <p className="small sw-err">{t('sw_start_failed')}</p>}
      <button type="button" className="btn tall gold" disabled={busy} onClick={onGo}>
        {t('sw_go')}<small>{t('sw_go_sub')}</small>
      </button>
      <button type="button" className="sw-link center" disabled={busy} onClick={onClose}>{t('sw_not_now')}</button>
    </Sheet>
  )
}

// Blocked: an unlock is waiting (names the goal) or NIM is being unstaked outside Dibs.
function BlockedSheet({ item, releaseAt, onClose }) {
  const { t, lang, go, address } = useApp()
  const time = timeStr(releaseAt, lang) || ''
  const blocking = item ? listGoals(address).find((g) => g.status === 'unlocking') : null
  return (
    <Sheet title={t('sw_blocked_title')} onClose={onClose}>
      {item
        ? <>
            <p className="pool-lead">{t('sw_blocked', { item, time })}</p>
            {blocking && <button type="button" className="btn tall" onClick={() => { onClose(); go('goal', { goalId: blocking.id }) }}>{t('sw_blocked_open')}</button>}
          </>
        : <p className="pool-lead">{t('sw_blocked_outside', { time })}</p>}
    </Sheet>
  )
}

// A paused-action notice (clock icon, soft butter background). Reads the gate (state, pool, time) and picks the line:
// recovery has no pool name (sw_pause_recover), ready points at finishing (sw_pause_ready), moving names pool and time.
export function SwitchPausedNotice({ gate, which = 'other' }) {
  const { t, lang } = useApp()
  const { state, pool, releaseAt } = gate || {}
  const time = releaseAt != null ? readyTimeText(releaseAt, lang) : ''
  if (state === 'recovering' || state === 'recovering-wait') return <Notice tone="wait" title={t('sw_recover')} sub={t('sw_pause_recover')} />
  if (state === 'ready') return <Notice tone="wait" title={t('sw_ready')} sub={t('sw_pause_ready', { pool })} />
  const key = which === 'add' ? 'sw_pause_add' : which === 'unlock' ? 'sw_pause_unlock' : 'sw_pause_other'
  return <Notice tone="wait" title={t('sw_moving', { pool })} sub={t(key, { pool, time })} />
}

// A calm notice when the user's own pool has stopped earning (the service says it is off), with a button that opens the
// picker. `once`: shown at most once a calendar day per pool (Home); without it, shown every time (Savings).
// The once-a-day decision per pool is cached for the session, so a remount (React re-mounts effects in dev, and Home
// re-mounts on navigation) keeps the same answer instead of re-reading the stamp it just wrote and hiding itself.
const downDecision = new Map()
export function PoolDownNotice({ down, onChange, once = false }) {
  const { t } = useApp()
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!down) { setShow(false); return }
    if (!once) { setShow(true); return }
    if (!downDecision.has(down.pool)) {
      const fresh = !poolDownSeenToday(down.pool)
      downDecision.set(down.pool, fresh)
      if (fresh) markPoolDownSeen(down.pool)
    }
    setShow(downDecision.get(down.pool))
  }, [down?.pool, once]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!down || !show) return null
  return <Notice tone="info" title={t('sw_pool_down', { pool: down.pool })}
    actions={[{ label: t('sw_pool_down_cta'), onClick: onChange }]} />
}

// Home and Savings mount this for the banner + overlay; Home also shows the pool-not-earning notice once a day.
export function PoolSwitchBanner({ address, onReload }) {
  const { banner, overlay, poolDown, onChange } = useSwitchController({ address, onReload })
  if (!banner && !overlay && !poolDown) return null
  return <>{poolDown && <PoolDownNotice down={poolDown} onChange={onChange} once />}{banner}{overlay}</>
}
