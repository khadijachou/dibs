// The stamp moment (Dibs 2.0.2): a short pop-up over the code screen, once per brand, the first time a card from that
// brand is received. Reward-popup style (part 27a: radius 28, 2 px edge, 0 6px 0 edge, blurred backdrop). It appears
// AFTER the card entrance and never covers the code; it closes on a tap anywhere. Display only: it reads nothing and
// sends nothing, and the gift-card code never reaches it (it is built from the collection data, not the redemption).
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../App.jsx'
import { ChunkyButton } from './chunky.jsx'
import Stamp from './Stamp.jsx'
import { playTing } from '../lib/sound.js'

const reducedMotion = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }

// props: { stamp, neighbours, got, total, badge, brandName, onSee, onClose }. neighbours = up to two other got stamps,
// shown faded either side of the new one. badge = a set-badge id earned by this card, or null.
export default function StampMoment({ stamp, neighbours = [], got, total, badge, brandName, onSee, onClose }) {
  const { t } = useApp()
  const okRef = useRef(null)
  useEffect(() => {
    playTing() // the badge bell, same as a new badge; playTing respects the Sound setting
    okRef.current?.focus({ focusVisible: false })
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const left = neighbours[0] || null
  const right = neighbours[1] || null
  const centerCls = `cs-m-new${reducedMotion() ? ' cs-m-still' : ''}`

  return createPortal(
    <div className="po-m-bg" onClick={onClose}>
      <div className="po-m-card cs-m-card" role="dialog" aria-label={t('coll_new_title', { brand: brandName })} onClick={(e) => e.stopPropagation()}>
        <span className="po-m-chip">{t('coll_new')}</span>
        <div className="cs-m-strip" aria-hidden="true">
          {left && <Stamp stamp={left} size={44} className="cs-m-side" />}
          <span className={centerCls}><Stamp stamp={stamp} size={64} /></span>
          {right && <Stamp stamp={right} size={44} className="cs-m-side" />}
        </div>
        <h2 className="cs-m-title">{t('coll_new_title', { brand: brandName })}</h2>
        <p className="po-m-line cs-m-line">
          {`${t('coll_count', { got, total })}.`}
          {badge ? ` ${t('coll_new_badge', { brand: brandName, badge: t(`badge_${badge}`) })}` : ''}
        </p>
        <div className="po-m-acts">
          <ChunkyButton ref={okRef} variant="primary" size={56} className="cs-m-see" onClick={onSee}>{t('coll_see')}</ChunkyButton>
          <ChunkyButton variant="secondary" size={56} onClick={onClose}>{t('po_m_close')}</ChunkyButton>
        </div>
      </div>
    </div>,
    document.body,
  )
}
