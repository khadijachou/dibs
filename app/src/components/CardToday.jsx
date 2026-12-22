import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { listGoals, savedNim } from '../lib/goals.js'
import { findItem } from '../lib/catalog.js'
import { useCatalogReady } from '../lib/useCatalog.js'
import { freeNimOf } from '../lib/readyState.js'
import { cardToday, changeTone, fmtPctChange } from '../lib/cardToday.js'
import { getRate7d } from '../lib/rate7d.js'
import { fmtNim } from '../lib/format.js'
import { Icon } from './ui.jsx'
import { ChunkyButton, ChunkyCard } from './chunky.jsx'
import { readWallet } from './ReadyState.jsx'

// What the goal's card costs today (lib/cardToday.js). The wallet as useReady reads it (readWallet, the header
// balance standing in); the rate 7 days ago only for a saving goal on screen (lib/rate7d.js, once a day). Read only.
export function useCardToday(goal) {
  const { address, balance, prices } = useApp()
  const { loaded } = useCatalogReady() // re-render when the catalogue lands (2.1.3: it loads after Home is fresh)
  const [wallet, setWallet] = useState(null)
  const [rate7d, setRate7d] = useState(null)
  const has = Boolean(goal)
  const saving = goal?.status === 'saving'
  useEffect(() => {
    if (!has) return undefined
    let live = true
    readWallet().then((n) => { if (live && n != null) setWallet(n) })
    return () => { live = false }
  }, [has, balance])
  useEffect(() => {
    if (!saving) return undefined
    let live = true
    getRate7d().then((r) => { if (live) setRate7d(r) })
    return () => { live = false }
  }, [saving])
  // Until the catalogue is loaded there is no item to price the card from: no "card today" block (the goal keeps its
  // normal saving display). It fills in the moment the catalogue lands.
  if (!goal || !loaded) return null
  const free = freeNimOf(wallet ?? balance, listGoals(address))
  return cardToday(goal, findItem(goal.itemId), prices, { free, rate7d })
}

// Goal page, saving goals only: under 100 % the price today and how it moved; at 100 % what is missing, if anything.
export function CardTodayBlock({ goal, onAdd }) {
  const { t, lang } = useApp()
  const ct = useCardToday(goal)
  if (!ct || goal.status !== 'saving') return null
  const reached = savedNim(goal) >= goal.targetNim
  if (!ct.live) {
    if (reached || ct.planNim == null) return null
    return (
      <ChunkyCard as="section" className="ct">
        <div className="ct-row"><span className="ct-label">{t('ct_plan_price')}</span><span className="ct-val">{fmtNim(ct.planNim, lang)} NIM</span></div>
        <p className="ct-foot">{t('ct_no_rate')}</p>
      </ChunkyCard>
    )
  }
  if (!reached) {
    // Dibs 2.0 part 8b: one chunky row. The headline move (since you called dibs, else the 7-day change) as a badge:
    // a cheaper card (negative change) is mint; pricier or unchanged stays a neutral track badge (changeTone). Display only.
    const pct = ct.sincePct != null ? ct.sincePct : ct.d7Pct
    return (
      <ChunkyCard as="section" className="ct2">
        <span className="ct2-tile" aria-hidden="true"><Icon name="sparkle" size={20} /></span>
        <div className="ct2-main">
          <div className="ct2-title">{t('ct_title')}</div>
          <div className="ct2-sub">{t('ct_about', { n: fmtNim(ct.price, lang) })} · {t('ct_estimate')}</div>
        </div>
        {pct != null && pct !== 0 && <span className={`ct2-badge${changeTone(pct) === 'mint' ? ' mint' : ''}`}>{fmtPctChange(pct, lang)}</span>}
      </ChunkyCard>
    )
  }
  const moved = ct.kind === 'covered' || ct.since == null || ct.since === 0 ? ''
    : ct.since > 0 ? t('ct_more', { n: fmtNim(ct.since, lang) })
    : ct.gap > 0 ? t('ct_less', { n: fmtNim(-ct.since, lang) }) : ''
  const text = ct.kind === 'covered' ? t('ct_text_covered')
    : [moved, ct.kind === 'wallet' ? t('ct_text_wallet', { free: fmtNim(ct.free, lang) })
      : ct.kind === 'short' ? t('ct_text_short', { free: fmtNim(ct.free, lang), add: fmtNim(ct.toAdd, lang) }) : ''].filter(Boolean).join(' ')
  return (
    <ChunkyCard as="section" className="ct">
      <div className="ct-row"><span className="ct-sub">{t('ct_price_today')}</span><span className="ct-val">{t('ct_about', { n: fmtNim(ct.price, lang) })}</span></div>
      <div className="ct-row"><span className="ct-sub">{t('ct_saved')}</span><span className="ct-val">{fmtNim(ct.saved, lang)} NIM</span></div>
      <div className="ct-line" />
      {ct.gap > 0
        ? <div className="ct-row"><span className="ct-label">{t('ct_missing')}</span><span className="ct-val ct-missing">{t('ct_about', { n: fmtNim(ct.gap, lang) })}</span></div>
        : <div className="ct-row"><span className="ct-covered"><Icon name="check" size={16} />{t('ct_covered')}</span></div>}
      {text && <p className="ct-text">{text}</p>}
      {ct.gap > 0 && <button type="button" className="ct-add" onClick={() => onAdd(ct.gap)}>{t('ct_add_first', { n: fmtNim(ct.gap, lang) })}</button>}
      <p className="ct-foot">{t('ct_estimate')}</p>
    </ChunkyCard>
  )
}

// Unlock page, before step 1: the card costs more today than the goal saved. Never blocks the unlock.
export function UnlockGapBand({ goal, onAdd }) {
  const { t, lang } = useApp()
  const ct = useCardToday(goal)
  if (goal?.status !== 'saving' || !ct?.live || !(ct.gap > 0)) return null // saving only: Add NIM opens on saving goals
  // Dibs 2.0 part 17: a butter chunky card with a coins tile; the NIM amounts bold. Each amount is wrapped in an
  // invisible marker, so the exact string is restyled without changing it. Same math, same Add NIM action.
  const M = '⁣'
  const parts = t('ct_unlock_band', { price: M + fmtNim(ct.price, lang) + M, saved: M + fmtNim(ct.saved, lang) + M, gap: M + fmtNim(ct.gap, lang) + M }).split(M)
  return (
    <ChunkyCard className="unl2-gap" role="status">
      <span className="unl2-gap-ic" aria-hidden="true"><Icon name="coins" size={18} stroke={2.2} /></span>
      <div className="unl2-gap-tx">
        <p>{parts.map((seg, i) => (i % 2 ? <b key={i}>{seg}</b> : seg))}</p>
        <ChunkyButton variant="secondary" size={44} className="unl2-gap-btn" onClick={() => onAdd(ct.gap)}>{t('ct_unlock_link')}</ChunkyButton>
      </div>
    </ChunkyCard>
  )
}
