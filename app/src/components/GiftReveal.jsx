import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../App.jsx'
import { Icon, BrandLogo } from './ui.jsx'
import { ChunkyCard } from './chunky.jsx'
import GiftBanner, { PlainGiftCard } from './GiftBanner.jsx'
import { brandByKey } from './FriendsParts.jsx'
import { detailText } from '../lib/itemName.js'
import { sayThanks, markGiftOpened, sayThanksDirect, markGiftOpenedDirect, setGiftIn } from '../lib/gifts.js'
import { getState as friendsState } from '../lib/friends.js'
import { open as openBox } from '../lib/giftBox.js'
import { playGoalDone, playClink } from '../lib/sound.js'
import { copyText } from '../lib/clipboard.js'
import { holidayDateOn } from '../lib/holidayState.js'

// Gift reveal (v1.7.2): the full-screen overlay the RECEIVER gets for a gift a friend marked as sent (lib/reveal.js
// picks the next one; App.jsx mounts this above Home and the nav, only with Friends on). Three states: a sealed card
// that waits for a tap, a ~1 s opening with confetti and the app's celebration sound (only if Sound is on), then the
// open banner with the message, the brand row and Say thanks. Display only: it never moves NIM, never shows a code or a
// wallet address, and implies no partnership with the shop or a brand. Props: { gift, onClose }. onClose marks the gift
// seen on this phone (so it never reopens) and closes; every exit (Later, the x, Say thanks) goes through it.
const prefersReduced = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }

// The sealed gift card drawn in code (state 1): coral gradient, a butter ribbon across the middle, a cream hexagon with
// a coral hexagon inside. No brand logo. Tilted by CSS (.rv-sealed).
// holiday (2.1.12): while the receiving phone is in the holiday window (date only, the switch does not apply here), the
// sealed card is holiday wrap: mint paper with cream dots, a coral ribbon cross and a butter centre hexagon. Sending,
// encryption and opening are unchanged; only the picture while the card is closed.
function SealedCard({ holiday = false }) {
  if (holiday) {
    return (
      <div className="rv-sealed rv-sealed-hol" aria-hidden="true">
        <svg viewBox="0 0 300 190" preserveAspectRatio="xMidYMid meet">
          <defs><linearGradient id="rv-seal-hol" x1="0" y1="0" x2="300" y2="190" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#15896A" /><stop offset="1" stopColor="#0E6A51" /></linearGradient></defs>
          <rect x="6" y="6" width="288" height="178" rx="20" fill="url(#rv-seal-hol)" />
          {/* Cream dots, kept clear of the ribbon cross and the centre. */}
          <g fill="#FFF6EC" opacity="0.5">
            <circle cx="40" cy="34" r="4" /><circle cx="252" cy="42" r="4" /><circle cx="60" cy="140" r="4" /><circle cx="240" cy="148" r="4" />
            <circle cx="30" cy="96" r="3.2" /><circle cx="272" cy="96" r="3.2" /><circle cx="96" cy="26" r="3.2" /><circle cx="204" cy="26" r="3.2" /><circle cx="96" cy="164" r="3.2" /><circle cx="204" cy="164" r="3.2" />
          </g>
          {/* A coral ribbon cross. */}
          <rect x="132" y="6" width="36" height="178" fill="#E8482A" />
          <rect x="6" y="77" width="288" height="36" fill="#E8482A" />
          {/* A butter centre hexagon over the knot. */}
          <polygon points="150,64 173,78 173,112 150,126 127,112 127,78" fill="#FFC94D" />
        </svg>
      </div>
    )
  }
  return (
    <div className="rv-sealed" aria-hidden="true">
      <svg viewBox="0 0 300 190" preserveAspectRatio="xMidYMid meet">
        <defs><linearGradient id="rv-seal" x1="0" y1="0" x2="300" y2="190" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#E8482A" /><stop offset="1" stopColor="#B8321B" /></linearGradient></defs>
        <rect x="6" y="6" width="288" height="178" rx="20" fill="url(#rv-seal)" />
        <rect x="6" y="82" width="288" height="26" fill="#FFC94D" />
        <polygon points="150,54 177,70 177,102 150,118 123,102 123,70" fill="#FFF6EC" />
        <polygon points="150,76 163,84 163,100 150,108 137,100 137,84" fill="#E8482A" />
      </svg>
    </div>
  )
}

// The opening confetti (state 2): hexagons, dots and short bars in butter, cream, teal and coral. Decorative.
const CONFETTI = ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11']
const Confetti = () => <div className="rv-confetti" aria-hidden="true">{CONFETTI.map((c) => <i key={c} className={`rvc ${c}`} />)}</div>

// labRed is a Lab-only prop (never read from the gift, which comes from the Friends server): a FAKE redemption that
// seeds the ticket so the preview can show it without the real box crypto. Only Lab.jsx passes it; a real gift decrypts
// its own box, so red stays null until openBox succeeds. The code shown this way is never real.
export default function GiftReveal({ gift, onClose, labRed = null }) {
  const { t, toast, lang } = useApp()
  const reduced = prefersReduced()
  const [phase, setPhase] = useState('closed') // 'closed' | 'opening' | 'open'
  const [thanked, setThanked] = useState(Boolean(gift?.thanked))
  const [busy, setBusy] = useState(false)
  // The sealed code (v1.7.3): when the gift carries a box, decrypt it on this phone the moment the card opens. red is
  // the { code, pin, link } once opened; openErr means the box could not be opened on this phone (a new device).
  const [red, setRed] = useState(labRed || null)
  const [openErr, setOpenErr] = useState(false)
  // Dibs 2.0 part 27b: the code sits under a butter "Tap to reveal" cover (part 19), so it is not on screen (or in a
  // screenshot) until tapped. Display only: the box is already decrypted (red); this toggle never touches copy/thanks.
  const [showCode, setShowCode] = useState(false)
  const name = gift?.from?.name || ''
  const brand = brandByKey(gift?.brandKey)
  const brandName = (brand?.name || gift?.brandKey || '').replace(/ gift card$/i, '')
  // The card value the giver chose to show (v1.7.6), formatted like card values elsewhere ("10 EUR", fr "2,50 EUR").
  const valText = gift?.value ? detailText(t, { itemDetail: gift.value }) : ''
  const hasBanner = gift?.banner && gift.banner !== 'none'
  const hasBox = Boolean(gift?.box)
  const isDirect = gift?.kind === 'direct' // a direct gift (v1.7.4): no "From your wishlist." line, keyed by giftId
  const pinLabel = t('done_pin')

  // State 2 runs for about a second, then opens. Reduced motion skips straight to state 3 (a plain fade). The sound
  // follows the Sound setting either way (playGoalDone is silent when Sound is off).
  const open = () => {
    if (reduced) { playGoalDone(); setPhase('open'); return }
    setPhase('opening')
    playGoalDone()
  }
  useEffect(() => {
    if (phase !== 'opening') return undefined
    const id = setTimeout(() => setPhase('open'), 1050)
    return () => clearTimeout(id)
  }, [phase])

  // Open the sealed box when the card opens (state 3). Decrypt with this phone's key, keep the redemption locally so the
  // Wishlist card can show it again, then tell the server it is opened (which deletes the boxes). A box that cannot be
  // opened (a new phone, or an expired box) falls back to the "outside Dibs" line plus "ask again".
  useEffect(() => {
    if (phase !== 'open' || !hasBox || red || openErr) return
    let live = true
    const aad = `${friendsState()?.id || ''}:${gift.brandKey}:${gift.from?.id || ''}`
    openBox(gift.box, aad)
      .then((r) => {
        if (!live) return
        setRed(r)
        setGiftIn(gift, r) // keep this gift card on the phone (Wishlist "Show code")
        ;(isDirect ? markGiftOpenedDirect(gift.giftId) : markGiftOpened(gift.brandKey)).catch(() => { /* quiet: it will be reported again next time */ })
      })
      .catch(() => { if (live) setOpenErr(true) })
    return () => { live = false }
  }, [phase]) // eslint-disable-line react-hooks/exhaustive-deps

  const copy = async (text, key) => { if (text && (await copyText(text))) { toast(t(key)); playClink() } }

  const say = async () => {
    setBusy(true)
    try { await (isDirect ? sayThanksDirect(gift.giftId) : sayThanks(gift.brandKey)); setThanked(true); setTimeout(onClose, 600) }
    catch { toast(t('frd_save_fail')); setBusy(false) } // the overlay stays; the user can try again or tap Later
  }

  return createPortal(
    <div className={`rv-bg rv-${phase}${reduced ? ' rv-reduced' : ''}`} role="dialog" aria-modal="true" aria-label={t('rv_over')}>
      <button type="button" className="rv-x" aria-label={t('rv_later')} onClick={onClose}><Icon name="close" size={22} stroke={2} /></button>

      {phase === 'closed' ? (
        <div className="rv-stage">
          <span className="rv-over">{t('rv_over')}</span>
          <SealedCard holiday={holidayDateOn()} />
          <h2 className="rv-title">{t('rv_title', { name })}</h2>
          {!isDirect && <p className="rv-sub">{t('rv_sub')}</p>}
          <div className="rv-acts">
            <button type="button" className="btn rv-open-btn" onClick={open}>{t('rv_open')}</button>
            <button type="button" className="btn ghost" onClick={onClose}>{t('rv_later')}</button>
          </div>
        </div>
      ) : (
        <div className="rv-stage">
          {phase === 'opening' && <Confetti />}
          <span className="rv-over">{t('rv_over')}</span>
          <div className="rv-banner-wrap">
            {hasBanner ? <GiftBanner banner={gift.banner} /> : <PlainGiftCard />}
          </div>
          {phase === 'open' && (
            <>
              {gift.message && <p className="rv-msg">{gift.message}</p>}
              <div className="rv-brand">
                {brand && <BrandLogo brand={brand} className="frd-brand-logo" />}
                <span className="frd-row-mid"><b>{t('rv_card', { brand: brandName })}{valText ? ` · ${valText}` : ''}</b><small>{t('rv_from', { name })}</small></span>
              </div>
              {hasBox ? (
                red ? (
                  <ChunkyCard className="rv-ticket">
                    <div className="tkt-head"><span className="tkt-label">{t('done_code')}</span></div>
                    {showCode ? (
                      <button type="button" className="tkt-code on" aria-label={t('done_copy')} onClick={() => copy(red.code || red.link, 'done_copied')}>{red.code || red.link}</button>
                    ) : (
                      <button type="button" className="tkt-cover" aria-label={t('done_reveal')} onClick={() => setShowCode(true)}>
                        <Icon name="eye" size={18} stroke={2} /><span>{t('done_reveal')}</span>
                      </button>
                    )}
                    {red.pin && showCode && (
                      <>
                        <span className="tkt-label tkt-label-pin">{pinLabel}</span>
                        <button type="button" className="tkt-code on" aria-label={pinLabel} onClick={() => copy(red.pin, 'done_pin_copied')}>{red.pin}</button>
                      </>
                    )}
                    {showCode && (
                      <div className="rv-copy-acts">
                        <button type="button" className="btn gold rv-copy-btn" onClick={() => copy(red.code || red.link, 'done_copied')}>{t('done_copy')}</button>
                        {red.pin && <button type="button" className="btn ghost rv-copy-btn" onClick={() => copy(red.pin, 'done_pin_copied')}>{t('frd_gift_copy_pin')}</button>}
                      </div>
                    )}
                    <p className="rv-code">{t('rv_locked_you', { name })}</p>
                  </ChunkyCard>
                ) : openErr ? (
                  <>
                    <p className="rv-code">{t('rv_code', { name })}</p>
                    <p className="rv-code rv-ask">{t('frd_gift_ask_again', { name })}</p>
                  </>
                ) : <p className="rv-code">{t('rv_locked_you', { name })}</p>
              ) : (
                <p className="rv-code">{t('rv_code', { name })}</p>
              )}
              <div className="rv-acts">
                {thanked
                  ? <button type="button" className="btn rv-open-btn" disabled>{t('rv_thanks_sent')}</button>
                  : <button type="button" className="btn rv-open-btn" disabled={busy} onClick={say}>{t('rv_thanks', { name })}</button>}
                <button type="button" className="btn ghost" onClick={onClose}>{t('rv_later')}</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>,
    document.body,
  )
}
