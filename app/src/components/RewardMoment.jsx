import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../App.jsx'
import { fmtEarned } from '../lib/format.js'
import { localDay } from '../lib/rewardMoment.js'
import { playRewardChime, playRewardLastNote } from '../lib/sound.js'
import { Medal } from './Badge.jsx'

// The reward moment (v1.10.3): a short popup over the blurred Home, at most once a day, when the pool-earned total grew
// enough since the previous opening (lib/rewardMoment.js decides; App.jsx mounts this in place of Welcome back). Display
// only: it reads nothing and sends nothing. The amount is this launch's Home-line growth (lib/earnLog.js launchGrowth),
// never a payout. Not a casino: no confetti, no coins, no flashing, no loop. The five leaves open once and stay.
// Props: { growth, pool, badge, onClose, onSee }. onSee opens the Rewards page; onClose closes (ghost / veil / Escape /
// back). The day (dibs.rewardMomentDay) is written here, when the popup actually appears, not when it was decided.
const DAY_KEY = 'dibs.rewardMomentDay'
const reducedMotion = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }

// Five leaves in an arc over a soft mint glow: three mint, two butter (indexes 1 and 3). Each rises from the centre and
// turns as it goes (CSS .po-m-leaf, staggered by --d). Decorative, so aria-hidden.
const LEAF = 'M11 1 C 17 7 19 15 11 25 C 3 15 5 7 11 1 Z'
const LEAVES = [
  { tx: -50, ty: -6, rot: -62, d: 0, kind: 'mint' },
  { tx: -28, ty: -22, rot: -30, d: 34, kind: 'butter' },
  { tx: 0, ty: -32, rot: 0, d: 101, kind: 'mint' },
  { tx: 28, ty: -22, rot: 30, d: 68, kind: 'butter' },
  { tx: 50, ty: -6, rot: 62, d: 135, kind: 'mint' },
]

export default function RewardMoment({ growth, pool, badge, onClose, onSee, preview = false }) {
  const { t, lang } = useApp()
  const reduced = useMemo(reducedMotion, [])
  const [shown, setShown] = useState(reduced ? growth : 0)
  const played = useRef(false) // the chime played on appear (audio was already unlocked)
  const toneDone = useRef(false) // the single tap note has played (never twice, never both)
  const okRef = useRef(null)

  // Appear: write the day (once per calendar day is enforced by lastDay), focus the primary button, Escape closes, and
  // play the chime if the page already allows sound (otherwise the popup is silent and one note plays on a tap).
  useEffect(() => {
    if (!preview) { try { localStorage.setItem(DAY_KEY, localDay()) } catch { /* private mode */ } } // Lab previews write nothing
    played.current = playRewardChime()
    // Keep focus on the primary button (screen readers and keyboards need it), but not the focus ring: focusVisible:false
    // tells the engine this is not keyboard focus, so the ring (.po-m- :focus-visible) shows only when someone tabs.
    okRef.current?.focus({ focusVisible: false })
    const onKey = (e) => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // The count-up: 0 -> growth over 765 ms, ease-out, always a valid figure. Reduced motion snaps to the final figure.
  useEffect(() => {
    if (reduced) { setShown(growth); return undefined }
    const DUR = 765
    const start = performance.now()
    let raf
    const tick = (now) => {
      const p = Math.min(1, (now - start) / DUR)
      const e = 1 - Math.pow(1 - p, 3)
      setShown(p < 1 ? growth * e : growth)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [growth, reduced])

  // A tap on either button: if the chime did not play on appear, one soft note plays from this tap, once.
  const tapNote = () => { if (!played.current && !toneDone.current) { toneDone.current = true; playRewardLastNote() } }
  const close = () => { tapNote(); onClose() }
  const see = () => { tapNote(); onSee() }

  const nim = fmtEarned(growth, lang).replace(/^\+/, '') // the plain figure for the aria label ("21")

  return createPortal(
    <div className="po-m-bg" onClick={close}>
      <div className="po-m-card" role="dialog" aria-label={t('po_m_label', { pool, nim })} onClick={(e) => e.stopPropagation()}>
        <div className="po-m-leaves" aria-hidden="true">
          <span className="po-m-glow" />
          {LEAVES.map((l, i) => (
            <span key={i} className={`po-m-leaf po-m-leaf-${l.kind}`} style={{ '--tx': `${l.tx}px`, '--ty': `${l.ty}px`, '--rot': `${l.rot}deg`, '--d': `${l.d}ms` }}>
              <svg viewBox="0 0 22 26" width="22" height="26"><path d={LEAF} /></svg>
            </span>
          ))}
        </div>
        {pool && <span className="po-m-chip">{pool}</span>}
        <div className="po-m-amount" aria-hidden="true">{fmtEarned(shown, lang)}<small> NIM</small></div>
        <p className="po-m-line">{t('po_m_line')}</p>
        {badge && (
          <div className="po-m-badge-row">
            <Medal id={badge} earned size={40} />
            <span className="po-m-badge-tx"><b>{t('po_m_badge', { badge: t(`badge_${badge}`) })}</b><small>{t(`badge_${badge}_done`)}</small></span>
          </div>
        )}
        <div className="po-m-acts">
          <button type="button" ref={okRef} className="btn po-m-see" onClick={see}>{t('po_m_see')}</button>
          <button type="button" className="btn ghost po-m-close" onClick={close}>{t('po_m_close')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
