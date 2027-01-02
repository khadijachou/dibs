// Together, part 2 (v2.2.2): the owner's "Say thanks" for a chip in, and the "together" moment when a goal a friend
// chipped in to is ready. All the rules, storage and the signed send live in lib/together.js; this file only draws and
// wires them. Owner side only: never shows an address, a gift code, an amount on a thanks, or a giver ranking.
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../App.jsx'
import { Icon, BrandLogo, Sheet } from './ui.jsx'
import { ChunkyButton } from './chunky.jsx'
import { FriendAvatar } from './Avatar.jsx'
import { friendInfo } from '../lib/friends.js'
import { giftMessageError } from '../lib/gifts.js'
import { sendThanks, thanksResult, markThanked, markThxHidden, liveContributors, firstUnthanked, joinNames } from '../lib/together.js'

const QUICK = ['tg_q1', 'tg_q2', 'tg_q3'] // the three quick chips; the first one is preselected into the field
const MAX = 80 // the thanks message limit (spec section 1): shorter than a gift message

// A pill on a deposit row with `from`: "♡ Say thanks" (outline) or "✓ Thanks sent" (mint). Tapping opens the sheet.
export function ThanksPill({ sent, onClick }) {
  const { t } = useApp()
  return sent
    ? <span className="tg-pill sent"><Icon name="check" size={12} stroke={3} />{t('tg_sent')}</span>
    : <button type="button" className="tg-pill" onClick={onClick}><Icon name="heart" size={12} stroke={2.6} />{t('tg_say')}</button>
}

// The thanks sheet. The owner picks a quick chip or writes a few words (gift message rules, 80-char counter), then Send.
// sendThanks maps the HTTP result: 200 / 409 -> thanked (Thanks sent); 403 / 404 -> the thanks can't be sent, hide the
// button for this hash (tg_err); a network error keeps the sheet open (cp_down_title). An empty message is allowed.
export function ThanksSheet({ friendId, brandName, hash, onClose, onSent, onHidden }) {
  const { t, toast } = useApp()
  const f = friendInfo(friendId) || { name: '' }
  const [message, setMessage] = useState(() => t('tg_q1')) // the first quick chip is preselected
  const [busy, setBusy] = useState(false)
  const linkErr = giftMessageError(message) === 'link'
  const len = [...message].length

  const send = async () => {
    if (busy || linkErr) return
    setBusy(true)
    let status
    try { await sendThanks(hash, message.trim()); status = 200 }
    catch (e) { status = e?.status ?? 0 }
    setBusy(false)
    const r = thanksResult(status)
    if (r === 'sent') { markThanked(hash); toast(t('tg_sent')); onSent?.(hash); onClose?.() } // 200 stored or 409 already there
    else if (r === 'hidden') { markThxHidden(hash); toast(t('tg_err')); onHidden?.(hash); onClose?.() } // 403/404: can't send
    else toast(t('cp_down_title')) // unreachable: keep the sheet open so the words are not lost
  }

  return (
    <Sheet label={t('tg_say')} onClose={onClose}>
      <div className="tg-sheet">
        <FriendAvatar avatar={f.avatar} name={f.name} size={64} frame={f.look?.frame} />
        <h2>{t('tg_title', { name: f.name })}</h2>
        <p className="tg-sub">{t('tg_sheet_sub', { brand: brandName })}</p>
        <div className="tg-chips">
          {QUICK.map((k) => (
            <button key={k} type="button" className={`tg-chip${message === t(k) ? ' on' : ''}`} onClick={() => setMessage(t(k))}>{t(k)}</button>
          ))}
        </div>
        <div className="tg-msg">
          <textarea className="tg-msg-field" rows={2} maxLength={MAX} value={message} aria-label={t('tg_title', { name: f.name })}
            onChange={(e) => setMessage(e.target.value)} />
          <small>{len} / {MAX}</small>
        </div>
        {linkErr && <div className="cp-low"><Icon name="info" size={15} /><span>{t('frd_gift_link_refused')}</span></div>}
        <ChunkyButton variant="primary" size={56} disabled={busy || linkErr} onClick={send}>{t('tg_send')}</ChunkyButton>
      </div>
    </Sheet>
  )
}

// The together moment (spec section 2, option A: owner only). A po-m sheet: the brand logo with the contributors'
// avatars overlapping it, the names joined, then the usual next step (Start unlock) and, when someone is still
// un-thanked, a secondary Say thanks for the first of them. Contributors come from lib/together.js (first-deposit order,
// each once, removed friends left out). The parent decides when to mount it and marks the goal shown.
export function TogetherSheet({ goal, brand, onClose, onStartUnlock, onSayThanks }) {
  const { t } = useApp()
  const cs = liveContributors(goal)
  const names = cs.map((c) => c.name)
  const unthanked = firstUnthanked(goal)
  return createPortal(
    <div className="po-m-bg" onClick={onClose}>
      <div className="po-m-card tg-card" role="dialog" aria-label={t('tg_over')} onClick={(e) => e.stopPropagation()}>
        <span className="tg-over">{t('tg_over')}</span>
        <div className="tg-art">
          <span className="tg-logo"><BrandLogo brand={brand} /></span>
          <span className="tg-avs">{cs.map((c) => <span key={c.id} className="tg-av"><FriendAvatar avatar={c.avatar} name={c.name} size={40} frame={c.look?.frame} /></span>)}</span>
        </div>
        <h2 className="tg-h">{t('tg_ready', { brand: brand.name, names: joinNames(t, names) })}</h2>
        <p className="tg-sub">{t('tg_ready_sub')}</p>
        <div className="tg-acts">
          <ChunkyButton variant="primary" size={56} onClick={onStartUnlock}>{t('home_start_unlock')}</ChunkyButton>
          {unthanked && <ChunkyButton variant="secondary" size={50} onClick={() => onSayThanks(unthanked)}>{t('tg_say')}</ChunkyButton>}
        </div>
      </div>
    </div>, document.body)
}
