import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Icon } from './ui.jsx'
import { BRANDS } from '../lib/brands.js'
import { isWatched, watchAdd, watchRemove } from '../lib/watch.js'
import { playBackInStock } from '../lib/sound.js'

// The "Notify me when it's back" row on a sold-out brand sheet (spec section 2) and under the checkout 409 notice
// (section 4). The switch toggles the product on the phone-only watch list (lib/watch.js); nothing leaves the device.
// Off by default. product = `${brandKey}|${region}` (lib/watch.js productKey); label = "Steam (USA)".
export function NotifyRow({ product, label, goalId = null, compact = false }) {
  const { t } = useApp()
  const [on, setOn] = useState(() => isWatched(product))
  const toggle = () => {
    const next = !on
    setOn(next)
    if (next) watchAdd({ product, label, goalId })
    else watchRemove(product)
  }
  return (
    <div className={`so-notify chunk-card${compact ? ' compact' : ''}${on ? ' on' : ''}`}>
      <span className="so-bell" aria-hidden="true"><Icon name="bell" size={18} stroke={2.4} /></span>
      <span className="so-notify-tx"><b>{t('so_notify')}</b><small>{t(on ? 'so_notify_on' : 'so_notify_sub')}</small></span>
      <button type="button" role="switch" aria-checked={on} aria-label={t('so_notify')} className={`rd-sw${on ? ' on' : ''}`} onClick={toggle}><i /></button>
    </div>
  )
}

const SHOW_MS = 6000
const FIRST_LOOK_MS = 400
// Queued after the badge stamp (spec section 5, the one-overlay-at-a-time order): wait while a Nimiq Pay request is
// open, or a bottom sheet (.sheet-bg), the badge band (.bstamp), a milestone line (.ms-line), the Day-done stamp
// (.dq-done), a "Dibs!" stamp (.stamp) or the reward popup (.po-m-bg) is on screen.
const blockedByOverlay = () => { try { return Boolean(document.querySelector('.sheet-bg, .bstamp, .ms-line, .dq-done, .stamp, .po-m-bg')) } catch { return false } }

// The "Back in stock" banner: fixed at the top, mint, one per watched product that is now in stock. One logo (as sent,
// never redrawn) for a single product, else a bell with the labels joined by " · ". Taps through to onTap; closes by
// itself after 6 s, on the × or on a swipe up. A soft two-note chime (new, distinct from the badge ting), respecting
// the sound setting. items: [{ product, label, goalId }]; onTap and onClose are owned by App.jsx.
export function BackInStock({ items, onTap, onClose }) {
  const { t, isBlocked } = useApp()
  const [shown, setShown] = useState(false)
  const startY = useRef(null)
  useEffect(() => {
    if (!items?.length) return undefined
    let timer
    const tryShow = () => {
      if (isBlocked() || blockedByOverlay()) { timer = setTimeout(tryShow, 300); return }
      setShown(true)
      playBackInStock()
      timer = setTimeout(onClose, SHOW_MS)
    }
    timer = setTimeout(tryShow, FIRST_LOOK_MS)
    return () => clearTimeout(timer)
  }, [items, isBlocked, onClose])
  if (!items?.length || !shown) return null
  const one = items.length === 1
  const logo = one ? (BRANDS.find((b) => b.key === items[0].product.split('|')[0])?.logo || null) : null
  const onDown = (e) => { startY.current = (e.touches ? e.touches[0] : e).clientY }
  const onUp = (e) => {
    const y = (e.changedTouches ? e.changedTouches[0] : e).clientY
    if (startY.current != null && startY.current - y > 30) onClose()
    startY.current = null
  }
  return (
    <div className="so-back" role="status" onClick={onTap} onTouchStart={onDown} onTouchEnd={onUp}>
      <span className="so-back-logo">{logo ? <img src={logo} alt="" /> : <Icon name="bell" size={20} stroke={2.4} />}</span>
      <span className="so-back-tx">
        <small>{t('so_back')}</small>
        <b>{one ? items[0].label : items.map((i) => i.label).join(' · ')}</b>
        <em>{t('so_back_tap')}</em>
      </span>
      <button type="button" className="so-back-x" aria-label={t('ob_close')} onClick={(e) => { e.stopPropagation(); onClose() }}>
        <Icon name="close" size={18} stroke={2.4} />
      </button>
    </div>
  )
}
