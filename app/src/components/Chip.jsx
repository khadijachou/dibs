// Chip in to a friend's goal (v2.2 Together), the screens. All the chain and server logic lives in lib/chipIn.js; this
// file only draws and wires it. The owner side: the switch card (turn "Friends can chip in" on or off) and the waiting
// cards (a friend's chip-in, before it is added to the goal). The friend side: the Chip in pill and the sheet.
// Never shows an address (the owner's or the friend's), never a gift code, never a giver ranking or public total.
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Icon, BrandLogo, Sheet, useFiat } from './ui.jsx'
import { ChunkyCard, ChunkyButton } from './chunky.jsx'
import { FriendAvatar } from './Avatar.jsx'
import GiftBanner from './GiftBanner.jsx'
import { shareInvite } from './FriendsParts.jsx'
import { fmtNim } from '../lib/format.js'
import { fmtFiatValue } from '../lib/fiatValue.js'
import { getState, friendInfo } from '../lib/friends.js'
import { giftMessageError } from '../lib/gifts.js'
import { holidayDateOn } from '../lib/holidayState.js'
import { XP } from '../lib/xp.js'
import { chipRecFor, setChipSwitch, getChip, chipIn, recheckChipPending, getChipPending } from '../lib/chipIn.js'
import { isThanked, isThxHidden } from '../lib/together.js'
import { ThanksPill } from './Together.jsx'

const CHIPS = [1000, 5000, 10000]
const FREE_BANNERS = ['birthday', 'thanks', 'congrats', 'because'] // the free gift banner row (lib/giftBanners.js), reused

// ---- owner: the switch card (spec 2, option A) -------------------------------------------------------------------
// Shown on goal details under the hero, above the DibRow, only when the goal is chipEligible and Friends is on (the
// parent decides). The switch calls the 59b lifecycle: on publishes the record, off deletes it. The share button uses
// the existing Friends invite share sheet (no amount, no address in the text).
export function ChipSwitchCard({ goal, brand }) {
  const { t, address, toast } = useApp()
  const [on, setOn] = useState(() => Boolean(chipRecFor(goal.id)?.on))
  const [busy, setBusy] = useState(false)
  const toggle = async () => {
    if (busy) return
    const next = !on
    setBusy(true); setOn(next)
    try { await setChipSwitch(goal.id, address, next) }
    catch { setOn(!next); toast(t('cp_down_title')) } // publish failed: revert the switch, nothing was shared
    finally { setBusy(false) }
  }
  const code = getState()?.code
  return (
    <ChunkyCard className="cp-sw">
      <div className="cp-sw-row">
        <span className="v2tile t36 mint" aria-hidden="true"><Icon name="gift" size={18} stroke={2.2} /></span>
        <span className="cp-sw-tx"><b>{t('cp_switch')}</b><small>{t(on ? 'cp_switch_on' : 'cp_switch_off')}</small></span>
        <button type="button" role="switch" aria-checked={on} aria-label={t('cp_switch')} className={`rd-sw${on ? ' on' : ''}`} disabled={busy} onClick={toggle}><i /></button>
      </div>
      {on && code && <ChunkyButton variant="secondary" size={48} className="cp-share" onClick={() => shareInvite(t, code, toast)}><Icon name="share" size={16} /> {t('cp_share', { brand: brand.name })}</ChunkyButton>}
    </ChunkyCard>
  )
}

// ---- owner: a waiting card (spec 5), one per chip-in not yet added ----------------------------------------------
export function ChipWaitCard({ goal, brand, entry, onThanks }) {
  const { t, lang, go } = useApp()
  const f = friendInfo(entry.friendId)
  const name = (f && f.name) || t('frd_title') // a removed friend: a neutral label, never an id
  const hasBanner = entry.banner && entry.banner !== 'none'
  // v2.2.2 "Say thanks": a secondary button under Add to {brand}, or the mint "Thanks sent" pill once sent. Hidden when
  // the friend is gone (no friendInfo) or the server refused the thanks for this chip-in (isThxHidden).
  const canThank = Boolean(f) && !isThxHidden(entry.hash)
  const thanked = isThanked(entry.hash)
  return (
    <ChunkyCard className="cp-wait">
      <div className="cp-wait-top">
        <FriendAvatar avatar={f?.avatar} name={name} size={40} frame={f?.look?.frame} />
        <span className="cp-wait-tx"><b>{t('cp_got', { name, amount: fmtNim(entry.nim, lang) })}</b><small>{t('cp_wait_sub', { brand: brand.name })}</small></span>
      </div>
      {entry.message && (
        <div className="cp-msg">
          {hasBanner ? <span className="cp-msg-bn"><GiftBanner banner={entry.banner} thumb /></span> : <span className="v2tile t36 butter" aria-hidden="true"><Icon name="gift" size={18} stroke={2.2} /></span>}
          <span>{entry.message}</span>
        </div>
      )}
      <ChunkyButton variant="primary" size={58} className="cap cp-wait-add" onClick={() => go('goal', { goalId: goal.id, mode: 'add', amount: entry.nim, topUp: true, from: entry.friendId, chipHash: entry.hash })}>
        <span>{t('cp_add_to', { brand: brand.name })}</span><small>{t('confirm_hint')}</small>
      </ChunkyButton>
      {canThank && (thanked
        ? <span className="tg-pill sent tg-wait-thx"><Icon name="check" size={12} stroke={3} />{t('tg_sent')}</span>
        : <ChunkyButton variant="secondary" size={48} className="tg-wait-thx" onClick={() => onThanks?.({ friendId: entry.friendId, brandName: brand.name, hash: entry.hash })}>{t('tg_say')}</ChunkyButton>)}
    </ChunkyCard>
  )
}

// ---- friend: the Chip in pill on a friend's Active goal (spec 3) ------------------------------------------------
export function FriendChipBtn({ onClick }) {
  const { t } = useApp()
  return <button type="button" className="cp-fbtn" onClick={onClick}><Icon name="gift" size={14} stroke={2.4} />{t('cp_btn')}</button>
}

// Map a lib/chipIn.js result to the sheet state. 'refused' returns to the pick state (nothing was sent, let them retry).
const sheetState = (res) => (res === 'done' ? 'done' : res === 'unseen' ? 'unseen' : res === 'off' ? 'off' : res === 'down' ? 'down' : 'pick')

// The optional banner + message, reusing the gift banner picker and the gift message limits (giftMessageError). Collapsed
// by default behind one row; opens to the free banner row (plus the holiday banners in season) and a short message field.
function ChipCompose({ banner, setBanner, message, setMessage }) {
  const { t } = useApp()
  const [open, setOpen] = useState(false)
  const linkErr = giftMessageError(message) === 'link'
  const row = holidayDateOn() ? ['christmas', 'newyear', ...FREE_BANNERS] : FREE_BANNERS
  const summary = message.trim() || (banner !== 'none' ? t(`frd_banner_${banner}`) : '')
  return (
    <div className="cp-compose">
      <button type="button" className="cp-msgin" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="v2tile t36 butter" aria-hidden="true"><Icon name="gift" size={18} stroke={2.2} /></span>
        <span className="cp-msgin-t">{summary || t('cp_msg_ph')}</span>
        <Icon name="chevron" size={14} />
      </button>
      {open && (
        <>
          <div className="cp-pick" role="radiogroup" aria-label={t('frd_gift_banner_label')}>
            {row.map((b) => (
              <button type="button" key={b} role="radio" aria-checked={banner === b} aria-label={t(b === 'christmas' || b === 'newyear' ? `gb_${b}` : `frd_banner_${b}`)}
                className={`gift-pick-tile${banner === b ? ' on' : ''}`} onClick={() => setBanner(b)}><GiftBanner banner={b} thumb /></button>
            ))}
            <button type="button" role="radio" aria-checked={banner === 'none'} className={`gift-pick-tile gift-pick-none${banner === 'none' ? ' on' : ''}`} onClick={() => setBanner('none')}>{t('frd_gift_banner_none')}</button>
          </div>
          <textarea className="cp-msg-field" rows={2} maxLength={140} value={message} placeholder={t('frd_gift_msg_label')}
            onChange={(e) => setMessage(e.target.value)} aria-label={t('frd_gift_msg_label')} />
          {linkErr && <div className="cp-low"><Icon name="info" size={15} /><span>{t('frd_gift_link_refused')}</span></div>}
        </>
      )}
    </div>
  )
}

// The friend's sheet. Opens by asking the server for the record (getChip) now, so it can show off / down before anything
// is sent. The primary button calls lib/chipIn.js chipIn; Check again calls recheckChipPending (reads the pending hash,
// never resends). Neither the friend's nor the owner's address is ever shown.
export function ChipSheet({ ownerId, ownerName, ownerAvatar, ownerLook, chipRef, brand, pct, onClose }) {
  const { t, lang, balance } = useApp()
  const fiat = useFiat()
  const [state, setState] = useState('loading')
  const [amountStr, setAmountStr] = useState('1000')
  const [custom, setCustom] = useState(false)
  const [banner, setBanner] = useState('none')
  const [message, setMessage] = useState('')
  const [doneNim, setDoneNim] = useState(0)
  const inputRef = useRef(null)

  useEffect(() => {
    let live = true
    // A chip-in already in flight (an earlier unseen send): resume it rather than start a new one. Capture the pending
    // amount before rechecking, so a confirm-on-open done screen shows what was sent.
    const pend = getChipPending()
    if (pend) { setState('checking'); recheckChipPending().then((r) => { if (!live) return; if (r === 'done') setDoneNim(pend.nim ?? amount); setState(r === 'pick' ? 'pick' : sheetState(r)) }).catch(() => { if (live) setState('down') }); return () => { live = false } }
    getChip(chipRef).then(() => { if (live) setState('pick') }).catch((e) => { if (live) setState(e?.status === 404 ? 'off' : 'down') })
    return () => { live = false }
  }, [chipRef])

  const amount = Math.max(0, Math.floor(Number(amountStr) || 0))
  const wallet = balance != null ? Math.floor(balance) : null
  const low = wallet != null && amount > wallet
  const canSend = state === 'pick' && amount >= 1 && !low && giftMessageError(message) !== 'link'
  const fiatLine = amount > 0 ? fmtFiatValue(amount, fiat, lang) : null

  const pickChip = (v) => { setAmountStr(String(v)); setCustom(false) }
  const other = () => { setCustom(true); setTimeout(() => inputRef.current?.focus(), 0) }

  const send = async () => {
    setState('checking')
    try { const r = await chipIn({ friendId: ownerId, ref: chipRef, nim: amount, banner, message: message.trim() }); if (r === 'done') setDoneNim(amount); setState(sheetState(r)) }
    catch { setState('down') }
  }
  const checkAgain = async () => {
    setState('checking')
    // Read the pending amount BEFORE rechecking: recheck clears pending on confirmation, so the done screen must show
    // the amount actually sent, not the amount still typed in the field.
    const pendingNim = getChipPending()?.nim ?? amount
    try { const r = await recheckChipPending(); if (r === 'done') setDoneNim(pendingNim); setState(sheetState(r)) }
    catch { setState('down') }
  }

  const head = (
    <div className="cp-head">
      <span className="cp-lw"><span className="cp-logo"><BrandLogo brand={brand} /></span><span className="cp-av"><FriendAvatar avatar={ownerAvatar} name={ownerName} size={26} frame={ownerLook?.frame} /></span></span>
      <span className="cp-head-tx"><b>{t('cp_title', { name: ownerName, brand: brand.name })}</b><small>{t('cp_head_sub', { pct })}</small></span>
    </div>
  )

  if (state === 'done') return (
    <Sheet label={t('cp_btn')} onClose={onClose}>
      <div className="cp-done">
        <div className="cp-done-k"><b>Dibs!</b></div>
        <div className="cp-done-pair"><BrandLogo brand={brand} /><FriendAvatar avatar={ownerAvatar} name={ownerName} size={56} frame={ownerLook?.frame} /></div>
        <h2>{t('cp_done_title', { amount: fmtNim(doneNim, lang), name: ownerName })}</h2>
        <p>{t('cp_done_sub', { name: ownerName, brand: brand.name })}</p>
        <div className="cp-xp">+{XP.deposit} XP</div>
        <ChunkyButton variant="primary" size={52} onClick={onClose}>{t('cp_done_ok')}</ChunkyButton>
      </div>
    </Sheet>
  )
  if (state === 'checking' || state === 'unseen') return (
    <Sheet label={t('cp_btn')} onClose={onClose}>
      <div className="cp-done">
        <div className={`cp-spin${state === 'checking' ? ' spin' : ''}`} aria-hidden="true"><Icon name={state === 'checking' ? 'coins' : 'info'} size={26} /></div>
        <h2>{t(state === 'checking' ? 'cp_checking' : 'cp_unseen')}</h2>
        <p>{t(state === 'checking' ? 'cp_checking_sub' : 'cp_unseen_sub', { name: ownerName })}</p>
        {state === 'unseen' && <ChunkyButton variant="secondary" size={50} onClick={checkAgain}>{t('cp_check_again')}</ChunkyButton>}
      </div>
    </Sheet>
  )
  const blocked = state === 'off' || state === 'down' || state === 'loading'
  return (
    <Sheet label={t('cp_btn')} onClose={onClose}>
      <div className="cp-sheet">
        {head}
        {state === 'off' ? (
          <div className="cp-note"><Icon name="info" size={16} /><span><b>{t('cp_off_title', { name: ownerName })}</b><small>{t('cp_off_sub')}</small></span></div>
        ) : state === 'down' ? (
          <div className="cp-note"><Icon name="info" size={16} /><span><b>{t('cp_down_title')}</b><small>{t('cp_down_sub')}</small></span></div>
        ) : state === 'loading' ? (
          <div className="cp-note"><Icon name="info" size={16} /><span><b>{t('cp_checking')}</b></span></div>
        ) : (
          <>
            <div className="cp-amt">
              {custom
                ? <input ref={inputRef} className="cp-amt-v" inputMode="numeric" value={amountStr} onChange={(e) => setAmountStr(e.target.value.replace(/[^0-9]/g, ''))} aria-label={t('cp_send', { amount: '' }).trim()} />
                : <span className="cp-amt-v">{fmtNim(amount, lang)}</span>}
              <span className="cp-amt-u">NIM</span>
            </div>
            {fiatLine && <div className="cp-amt-f">≈ {fiatLine}</div>}
            <div className="pills">
              {CHIPS.map((v) => <button key={v} type="button" className={`pill${!custom && amount === v ? ' on' : ''}`} onClick={() => pickChip(v)}>{fmtNim(v, lang)}</button>)}
              <button type="button" className={`pill${custom ? ' on' : ''}`} onClick={other}>{t('cp_other')}</button>
            </div>
            {low && <div className="cp-low"><Icon name="info" size={15} /><span>{t('cp_low', { amount: fmtNim(wallet, lang) })}</span></div>}
            <ChipCompose banner={banner} setBanner={setBanner} message={message} setMessage={setMessage} />
            <div className="cp-safe"><Icon name="info" size={16} /><span>{t('cp_safe', { name: ownerName })}</span></div>
          </>
        )}
        <ChunkyButton variant="primary" size={60} className="cap" disabled={blocked || !canSend} onClick={send}>
          <span>{blocked ? t('cp_btn') : t('cp_send', { amount: fmtNim(amount, lang) })}</span>
          <small>{t('confirm_hint')}</small>
        </ChunkyButton>
      </div>
    </Sheet>
  )
}
