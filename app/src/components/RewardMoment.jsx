import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../App.jsx'
import { fmtEarned } from '../lib/format.js'
import { useFitAmount } from '../lib/fitAmount.js'
import { localDay } from '../lib/rewardMoment.js'
import { playRewardChime, playRewardLastNote } from '../lib/sound.js'
import { ChunkyButton } from './chunky.jsx'
import { Dib } from './Dib.jsx'
import { Medal } from './Badge.jsx'

// The reward moment (v1.10.3): a short popup over the blurred Home, at most once a day, when the pool-earned total grew
// enough since the previous opening (lib/rewardMoment.js decides; App.jsx mounts this in place of Welcome back). Display
// only: it reads nothing and sends nothing. The amount is this launch's Home-line growth (lib/earnLog.js launchGrowth),
// never a payout. Not a casino: no confetti, no coins, no flashing, no loop. The five leaves open once and stay.
// Props: { growth, pool, badge, onClose, onSee }. onSee opens the Rewards page; onClose closes (ghost / veil / Escape /
// back). The day (dibs.rewardMomentDay) is written here, when the popup actually appears, not when it was decided.
const DAY_KEY = 'dibs.rewardMomentDay'
const reducedMotion = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }

export default function RewardMoment({ growth, pool, badge, onClose, onSee, preview = false }) {
  const { t, lang } = useApp()
  const reduced = useMemo(reducedMotion, [])
  const [shown, setShown] = useState(reduced ? growth : 0)
  const played = useRef(false) // the chime played on appear (audio was already unlocked)
  const toneDone = useRef(false) // the single tap note has played (never twice, never both)
  const okRef = useRef(null)
  const amtRef = useRef(null)
  useFitAmount(amtRef, 48, 36) // long pool growth shrinks to 36 and never wraps, down to 320 px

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
        <Dib pose="stash" size={120} className="po-m-dib" />
        {pool && <span className="po-m-chip">{pool}</span>}
        <div className="po-m-amount" ref={amtRef} aria-hidden="true">{fmtEarned(shown, lang)}<small> NIM</small></div>
        <p className="po-m-line">{t('po_m_line')}</p>
        {badge && (
          <div className="po-m-badge-row">
            <Medal id={badge} earned size={40} />
            <span className="po-m-badge-tx"><b>{t('po_m_badge', { badge: t(`badge_${badge}`) })}</b><small>{t(`badge_${badge}_done`)}</small></span>
          </div>
        )}
        <div className="po-m-acts">
          <ChunkyButton ref={okRef} variant="primary" size={56} className="po-m-see" onClick={see}>{t('po_m_see')}</ChunkyButton>
          <ChunkyButton variant="secondary" size={56} className="po-m-close" onClick={close}>{t('po_m_close')}</ChunkyButton>
        </div>
      </div>
    </div>,
    document.body,
  )
}
