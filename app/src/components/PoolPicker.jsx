// The staking pool picker (v1.5): the "Pool" row on the Add screen of a first deposit, and the "Choose a pool" sheet.
// Shown only on a first deposit (no staker). Garuda Pool is the default, and the deposit works exactly as before when
// the user never taps "Change".
import { useState } from 'react'
import { useApp } from '../App.jsx'
import { Sheet } from './ui.jsx'
import { ChunkyCard, ChunkyButton } from './chunky.jsx'
import { checkedPool, DEFAULT_POOL, feeText, sameAddress } from '../lib/pools.js'

// "{fee} fee · pays every {n} hours": the fee part only when a fee is known, the hours part only when hours are known.
export function metaLine(t, lang, pool) {
  const fee = feeText(pool.fee, lang)
  const parts = []
  if (fee) parts.push(t('pool_fee', { fee }))
  if (pool.hours != null) parts.push(t('pool_pays', { n: pool.hours }))
  return parts.join(' · ')
}

// The logo tile (Dibs 2.0 part 25): a 42 px, radius-12 tile. The pool's own logo as an <img> exactly when it is valid
// (lib/pools.js validLogo), shown as sent and never redrawn; otherwise a letter tile (the pool initial) on a fixed tone
// by list position (index), the five tones repeating. The validity rule and the img source are unchanged.
const FALLBACK_TONES = 5
export function PoolLogo({ pool, index = 0 }) {
  if (pool.logo) return <img className="pool-logo" src={pool.logo} alt="" width="42" height="42" />
  const initial = (pool.name || '?').trim().charAt(0).toUpperCase() || '?'
  return <span className={`pool-logo pool-fallback pf${((index % FALLBACK_TONES) + FALLBACK_TONES) % FALLBACK_TONES}`} aria-hidden="true">{initial}</span>
}

// The default pool from baked data (no logo, no fee): shown while the list loads, or when it failed or lists only it.
const bakedDefault = () => { const d = checkedPool(DEFAULT_POOL); return { address: d.address, name: d.name, hours: d.hours, fee: null, logo: null } }

// pools: the pickable list, or null while it loads or after a failure. value: the current choice address.
// onChange(address): the parent saves it (setChoice) and reflects the new value. disabled: while a deposit is in flight.
export function PoolRow({ pools, value, onChange, disabled }) {
  const { t, lang } = useApp()
  const [open, setOpen] = useState(false)
  const loaded = Array.isArray(pools)
  const idx = loaded ? pools.findIndex((p) => sameAddress(p.address, value)) : -1
  const current = (idx >= 0 && pools[idx]) ||
    (checkedPool(value) ? { ...checkedPool(value), fee: null, logo: null } : bakedDefault())
  const fee = feeText(current.fee, lang)
  const canChange = loaded && pools.length >= 2 && !disabled
  return (
    <ChunkyCard className="pool-card">
      <PoolLogo pool={current} index={idx} />
      <div className="pool-tx">
        <span className="pool-over">{t('stake_pool')}</span>
        <b className="pool-name">{current.name}</b>
      </div>
      {fee && <span className="pool-fee">{t('pool_fee', { fee })}</span>}
      {canChange && <ChunkyButton variant="secondary" size={40} className="pool-change" onClick={() => setOpen(true)}>{t('accounts_change')}</ChunkyButton>}
      {open && <PoolSheet pools={pools} value={value} onClose={() => setOpen(false)} onUse={(a) => { onChange(a); setOpen(false) }} />}
    </ChunkyCard>
  )
}

// Switch mode (v1.9): pick where to MOVE the savings. The current pool is tagged "Current" and cannot be chosen, nothing
// is preselected, and the button is disabled ("Pick a pool") until a different pool is picked ("Move to {pool}"). Used by
// the Savings "Change" flow and by recovery ("Use {pool}"). Closing any other way changes nothing.
export function SwitchPoolSheet({ pools, currentAddress, onClose, onPick, title, lead, actionKey = 'sw_move_to' }) {
  const { t, lang } = useApp()
  const [sel, setSel] = useState(null) // nothing preselected
  const options = Array.isArray(pools) ? pools : []
  const selected = options.find((p) => sameAddress(p.address, sel)) || null
  return (
    <Sheet title={title || t('sw_pick_title')} onClose={onClose}>
      {lead && <p className="pool-lead">{lead}</p>}
      <div className="pool-opts" role="radiogroup" aria-label={title || t('sw_pick_title')}>
        {options.map((p, i) => {
          const current = currentAddress && sameAddress(p.address, currentAddress)
          const on = selected && sameAddress(p.address, selected.address)
          return (
            <button type="button" key={p.address} className={`pool-opt${on ? ' on' : ''}${current ? ' is-current' : ''}`}
              role="radio" aria-checked={on || false} disabled={current} onClick={() => !current && setSel(p.address)}>
              <PoolLogo pool={p} index={i} />
              <div className="pool-tx">
                <b className="pool-name">{p.name}{current && <span className="pool-current-tag">{t('sw_current')}</span>}</b>
                {metaLine(t, lang, p) && <span className="pool-sub">{metaLine(t, lang, p)}</span>}
              </div>
              {!current && <i className={`pool-tick${on ? ' on' : ''}`} aria-hidden="true">{on ? '✓' : ''}</i>}
            </button>
          )
        })}
      </div>
      <ChunkyButton variant="primary" size={56} className="pool-move" disabled={!selected} onClick={() => selected && onPick(selected)}>
        {selected ? t(actionKey, { pool: selected.name }) : t('sw_pick')}
      </ChunkyButton>
    </Sheet>
  )
}

// "Choose a pool": one row per pickable pool; selecting a row only moves the tick, "Use {pool}" saves and closes.
// Closing any other way changes nothing.
function PoolSheet({ pools, value, onClose, onUse }) {
  const { t, lang } = useApp()
  const [sel, setSel] = useState(value)
  const selected = pools.find((p) => sameAddress(p.address, sel)) || pools[0]
  return (
    <Sheet title={t('pool_pick_title')} onClose={onClose}>
      <p className="pool-lead">{t('pool_pick_lead')}</p>
      <div className="pool-opts" role="radiogroup" aria-label={t('pool_pick_title')}>
        {pools.map((p, i) => {
          const on = sameAddress(p.address, selected.address)
          return (
            <button type="button" key={p.address} className={`pool-opt${on ? ' on' : ''}`} role="radio" aria-checked={on} onClick={() => setSel(p.address)}>
              <PoolLogo pool={p} index={i} />
              <div className="pool-tx">
                <b className="pool-name">{p.name}</b>
                {metaLine(t, lang, p) && <span className="pool-sub">{metaLine(t, lang, p)}</span>}
              </div>
              <i className={`pool-tick${on ? ' on' : ''}`} aria-hidden="true">{on ? '✓' : ''}</i>
            </button>
          )
        })}
      </div>
      <ChunkyButton variant="primary" size={56} className="pool-use" onClick={() => onUse(selected.address)}>{t('pool_use', { pool: selected.name })}</ChunkyButton>
      <p className="pool-note">{t('pool_pick_note')}</p>
    </Sheet>
  )
}
