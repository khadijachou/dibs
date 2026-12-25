// Friends: the shared pieces (the turn-on sheet, the profile-back sheet, the add-by-code sheet, confirm sheets,
// the 3-way visibility switch, rows and the notice). Screens Friends.jsx and FriendProfile.jsx build on these.
import { useEffect, useState } from 'react'
import { useApp, useBlockBack } from '../App.jsx'
import { Sheet, Notice, Icon } from './ui.jsx'
import { ChunkyCard, ChunkyButton, DibSays } from './chunky.jsx'
import { Dib } from './Dib.jsx'
import { AnimalAvatar, FriendAvatar } from './Avatar.jsx'
import { getAvatar } from '../lib/avatars.js'
import { holidayHatOn } from '../lib/holidayState.js'
import { accentClass } from './LookParts.jsx'
import { getName } from '../lib/name.js'
import { NAME_MAX } from '../lib/name.js'
import { copyText } from '../lib/clipboard.js'
import { BRANDS, catalogBrands } from '../lib/brands.js'
import { getWishlist, subscribe as subscribeWishlist } from '../lib/wishlist.js'
import {
  turnOn, getState, getBackSeen, markBackSeen, getFriends, sendInvite, lookup, syncQuiet, inviteText, getVis, patchMe,
} from '../lib/friends.js'
import { setBoards, globalBoard, setBoardsAskNever, levelVisibilityForJoin, showGlobalSavers } from '../lib/boards.js'

// A friends error code -> a user-facing message. Anything else is the generic save failure.
export const errMsg = (t, code) => ({
  BAD_CODE: t('frd_err_bad_code'),
  OWN_CODE: t('frd_err_own'),
  ALREADY_FRIENDS: t('frd_err_already'),
  LIMIT: t('frd_err_limit'),
}[code] || t('frd_save_fail'))

// A brand object for a stored brand key (catalogue first, then the static list). Unknown keys return null.
export const brandByKey = (key) => (key ? catalogBrands().find((b) => b.key === key) || BRANDS.find((b) => b.key === key) || null : null)

// The item names used in the "keeps some things private" line and the switches. On Friends surfaces badges is "Badges"
// (frd_item_badges), not the Profile tab's "Your badges" (badges_title).
export const itemLabel = (t, key) => ({ avatar: t('frd_item_avatar'), level: t('frd_item_level'), badges: t('frd_item_badges'), totals: t('frd_item_totals'), cards: t('frd_item_cards'), goals: t('frd_item_goals'), wishlist: t('frd_item_wishlist') }[key] || key)

// Live Friends state for the screens that react to turn-on / off and visibility changes.
export function useFriends() {
  const [v, setV] = useState(() => getState())
  useEffect(() => {
    const on = () => setV(getState())
    window.addEventListener('dibs:friends', on)
    return () => window.removeEventListener('dibs:friends', on)
  }, [])
  return v
}

// Live wishlist (dibs.wishlist), for the Catalog hearts, the Profile row and the Wishlist screen.
export function useWishlist() {
  const [list, setList] = useState(getWishlist)
  useEffect(() => subscribeWishlist(() => setList(getWishlist())), [])
  return list
}

// Off / Friends / Everyone, as a segmented control. Full width so the labels fit at 360 px, including fr.
export function ThreeWay({ value, onChange, disabled }) {
  const { t } = useApp()
  const opts = [['off', t('frd_off')], ['friends', t('frd_title')], ['everyone', t('frd_everyone')]]
  return (
    <div className="frd-seg" role="group">
      {opts.map(([o, label]) => (
        <button type="button" key={o} lang={undefined} aria-pressed={o === value} disabled={disabled}
          className={o === value ? 'on' : ''} onClick={() => o !== value && onChange(o)}>{label}</button>
      ))}
    </div>
  )
}

export function Skeleton({ rows = 3 }) {
  return <div className="frd-skel" aria-hidden="true">{Array.from({ length: rows }, (_, i) => <div key={i} className="frd-skel-row" />)}</div>
}

// The one notice for a Friends screen that cannot load (down or timeout). Never shown on other screens.
export function FriendNotice({ onRetry }) {
  const { t } = useApp()
  return <Notice tone="info" title={t('frd_down_title')} sub={t('frd_down_sub')} actions={onRetry ? [{ label: t('retry'), onClick: onRetry }] : []} />
}

// A person row: their shared Nimiq avatar when they share it, otherwise a Dibs letter avatar (never an identicon
// drawn from someone else's seed), a name, an optional sub-line, and a right slot. look (a friend's shared look, if any)
// colours their name in their accent and rings their avatar in their frame; unknown values are ignored.
export function PersonRow({ avatar, name, sub, right, onClick, look = null }) {
  const inner = (
    <>
      <FriendAvatar avatar={avatar} name={name} size={40} className="frd-av" frame={look?.frame} />
      <span className="frd-row-mid"><b className={accentClass(look?.accent)}>{name}</b>{sub && <small>{sub}</small>}</span>
      {right}
    </>
  )
  return onClick
    ? <button type="button" className="frd-row" onClick={onClick}>{inner}</button>
    : <div className="frd-row">{inner}</div>
}

// The right-slot of a wish row on a friend's profile. status comes from the server's wishes map (from my own side):
//   undefined  a coral "Call dibs on it" button (opens the brand sheet to start a gift)
//   'mine'     a quiet "You called dibs" line (the row itself opens the goal, handled by the parent)
//   'taken'    a grey "Someone's on it" pill (another friend called dibs; not tappable, never who)
//   'mine_sent' "Gifted", plus "{name} says thanks" once the friend thanked
//   'gifted'   a grey "Gifted" pill (another friend marked it sent)
export function WishPill({ status, thanked, delivered, openedAt, name, onCall }) {
  const { t } = useApp()
  if (!status) return <button type="button" className="frd-gift-cta" onClick={onCall}>{t('frd_gift_call')}</button>
  if (status === 'mine') return <span className="frd-gift-mine">{t('frd_gift_mine')}</span>
  if (status === 'taken') return <span className="frd-pill">{t('frd_gift_taken')}</span>
  if (status === 'gifted') return <span className="frd-pill">{t('frd_gift_gifted')}</span>
  if (status === 'mine_sent') {
    // v1.7.3: a gift I delivered in Dibs adds "Delivered", then "Opened" once my friend opens it (giver-only fields).
    return (
      <span className="frd-gift-sent">
        <span className="frd-pill">{t('frd_gift_gifted')}</span>
        {openedAt ? <small className="frd-gift-deliv">{t('frd_gift_pill_opened')}</small>
          : delivered ? <small className="frd-gift-deliv">{t('frd_gift_pill_delivered')}</small> : null}
        {thanked && <small className="frd-gift-thanks">{t('frd_gift_thanks', { name })}</small>}
      </span>
    )
  }
  return null
}

// The muted line naming what a friend keeps private (names only, never data).
export function PrivateLine({ name, hidden }) {
  const { t } = useApp()
  if (!Array.isArray(hidden) || !hidden.length) return null
  const list = hidden.map((k) => itemLabel(t, k)).join(', ')
  return <p className="frd-private">{t('frd_private_line', { name, list })}</p>
}

// A plain confirm sheet (remove a friend, delete the profile). danger makes the main button red.
export function ConfirmSheet({ title, body, confirmLabel, cancelLabel, danger, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const go = async () => {
    setBusy(true); setErr(null)
    try { await onConfirm() } catch (e) { setErr(e); setBusy(false) }
  }
  const { t } = useApp()
  return (
    <Sheet title={title} onClose={busy ? () => {} : onClose}>
      {body && <p className="frd-sheet-lead">{body}</p>}
      {err && <p className="frd-quiet">{t('frd_save_fail')}</p>}
      <ChunkyButton variant={danger ? 'danger' : 'primary'} size={52} disabled={busy} onClick={go}>{confirmLabel}</ChunkyButton>
      <ChunkyButton variant="secondary" size={52} disabled={busy} onClick={onClose}>{cancelLabel}</ChunkyButton>
    </Sheet>
  )
}

// Asked once, before the first amount (totals, goals or cards) is shared. onConfirm saves and shares; onClose (the
// "Keep it off" button, the backdrop or Escape) leaves the row off and sends nothing.
export function AmountConsentSheet({ itemKey, value, onConfirm, onClose }) {
  const { t } = useApp()
  const everyone = value === 'everyone'
  const who = t(everyone ? 'frd_amt_who_everyone' : 'frd_amt_who_friends')
  const title = t(itemKey === 'totals' ? 'frd_amt_title_totals' : 'frd_amt_title_amounts')
  const body = t(itemKey === 'totals' ? 'frd_amt_body_totals' : 'frd_amt_body_amounts', { who })
  return (
    <Sheet title={title} onClose={onClose}>
      <ChunkyCard className="frd-amt-notice"><i className="frd-amt-dot" aria-hidden="true" /><p>{body}</p></ChunkyCard>
      <ChunkyButton variant="primary" size={52} onClick={onConfirm}>{t(everyone ? 'frd_amt_share_everyone' : 'frd_amt_share_friends')}</ChunkyButton>
      <ChunkyButton variant="secondary" size={52} onClick={onClose}>{t('frd_amt_keep')}</ChunkyButton>
      <p className="frd-note">{t('frd_amt_note')}</p>
    </Sheet>
  )
}

// Turn-on sheet: name, the Shared row (Nothing), Turn on. Blocks back while Nimiq Pay is open.
export function TurnOnSheet({ onClose }) {
  const { t, address } = useApp()
  const [name, setName] = useState(() => getName())
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState(false)
  const [err, setErr] = useState(null)
  const [slow, setSlow] = useState(false) // the first register can take up to a minute while the server wakes up
  useBlockBack(busy)
  useEffect(() => {
    if (!busy) { setSlow(false); return undefined }
    const id = setTimeout(() => setSlow(true), 6000)
    return () => clearTimeout(id)
  }, [busy])
  const clean = name.trim().slice(0, NAME_MAX)

  const submit = async () => {
    setBusy(true); setRefused(false); setErr(null)
    try {
      const out = await turnOn(clean)
      syncQuiet(address)
      if (out.restored && !getBackSeen()) { markBackSeen(); try { window.dispatchEvent(new Event('dibs:friends:back')) } catch { /* no window */ } }
      onClose()
    } catch (e) {
      setBusy(false)
      if (e.friendsError === 'SIGN_REFUSED') setRefused(true)
      else setErr(e)
    }
  }

  // Dibs 2.0 part 27a: the intro reads with Dib; the second sentence ("Off until you turn it on.") is coral bold. Split
  // at the first sentence boundary; en, fr and es all split cleanly on ". ", so no language falls back to the whole line.
  const lead = t('frd_turn_lead')
  const si = lead.indexOf('. ')
  const leadFirst = si >= 0 ? lead.slice(0, si + 1) : lead
  const leadRest = si >= 0 ? lead.slice(si + 2) : ''

  return (
    <Sheet title={t('frd_turn_on')} onClose={busy ? () => {} : onClose}>
      <DibSays className="frd-turn-says" size={84} art={<Dib pose="wave" size={84} />}
        text={leadRest ? <>{leadFirst} <b>{leadRest}</b></> : leadFirst} />
      <label className="frd-name-label" htmlFor="frd-name">{t('name_label')}</label>
      <input id="frd-name" className="name-input frd-name-chunky" value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder={t('name_label')} />
      <ChunkyCard className="frd-shared2">
        <span className="frd-shared2-ic" aria-hidden="true"><Icon name="eye" size={17} stroke={2.2} /></span>
        <span className="frd-row-mid"><b>{t('frd_shared')}</b><small>{t('frd_shared_sub')}</small></span>
        <span className="frd-pill">{t('frd_nothing')}</span>
      </ChunkyCard>
      {refused && <p className="frd-quiet">{t('frd_sign_refused')}</p>}
      {err && <p className="frd-quiet">{t('frd_save_fail')}</p>}
      {busy && slow && !refused && !err && <p className="frd-quiet">{t('frd_connecting')}</p>}
      <ChunkyButton variant="primary" size={56} className="frd-turn-btn" disabled={busy || !clean} onClick={submit}>{busy ? t('restake_waiting') : t('frd_turn_on')}</ChunkyButton>
      <p className="frd-note frd-note-center">{t('frd_no_account')}</p>
    </Sheet>
  )
}

// Join the leaderboard in one step (v1.9.0). Replaces the old join sheet everywhere. With Friends off it registers
// (the one wallet signature), sets the level visibility, and joins the boards in a single flow; with Friends on it just
// sets the level and joins (no approval). Opened from the Profile card and row, the Leaderboards join card, the two
// one-time offers (fromOffer: adds the "Don't ask again" link) and the What's new sheet. Light mode via the shared
// sheet and switch styles. The level-visibility rule (never lower a wider setting) and the count rule live in lib/boards.js.
export function JoinBoardsSheet({ onClose, fromOffer = false }) {
  const { t, address, go } = useApp()
  const friendsSt = useFriends()
  const friendsOn = Boolean(friendsSt?.on)
  const [name, setName] = useState(() => getName())
  const [friends, setFriends] = useState(true)
  const [global, setGlobal] = useState(true)
  const [shareLvl, setShareLvl] = useState(true)
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false) // the first register can take up to a minute while the server wakes up
  const [refused, setRefused] = useState(false)
  const [err, setErr] = useState(false)
  const [count, setCount] = useState(null) // Global savers (Friends on only); "{n} savers" from 10 up (option A)
  useBlockBack(busy)
  useEffect(() => {
    if (!busy) { setSlow(false); return undefined }
    const id = setTimeout(() => setSlow(true), 6000)
    return () => clearTimeout(id)
  }, [busy])
  useEffect(() => {
    if (!friendsOn) return undefined
    let live = true
    globalBoard().then((d) => { if (live && typeof d?.count === 'number') setCount(d.count) }).catch(() => { /* quiet: the plain sub stays */ })
    return () => { live = false }
  }, [friendsOn])
  const clean = name.trim().slice(0, NAME_MAX)
  const nameMissing = !friendsOn && !clean
  const globalSub = showGlobalSavers(friendsOn, count) ? t('bj_global_sub_n', { n: count }) : t('bj_global_sub')

  const join = async () => {
    setBusy(true); setRefused(false); setErr(false)
    try {
      // 1) Friends off: one register, its single wallet signature the only approval. Friends on: skipped.
      if (!friendsOn) await turnOn(clean)
      // 2) Share my level on: widen the level visibility (everyone with Global, else friends), never lowering a wider
      //    setting. Share off: leave the level visibility as it is.
      const nextLevel = levelVisibilityForJoin(getVis().level, { global, shareLevel: shareLvl })
      if (nextLevel) await patchMe({ visibility: { level: nextLevel } })
      // 3) Save the board choice, 4) upload the shared level, then open the board that is on.
      await setBoards({ friends, global })
      syncQuiet(address)
      go('boards', { tab: global ? 'global' : 'friends' })
      onClose()
    } catch (e) {
      setBusy(false)
      if (e.friendsError === 'SIGN_REFUSED') setRefused(true) // step 1 refused: nothing was written
      else setErr(true) // slow or failed: the sheet now reads as Friends on, so Join again redoes steps 2 to 4
    }
  }
  const never = () => { setBoardsAskNever(); onClose() }

  // Dibs 2.0 part 27b: Dib waves with the existing intro, the three toggles are chunky rows (part 26 .brd-sw-row2 with
  // 2.0 mint switches, same handlers), and the primary is a ChunkyButton. Same disabled rule, same strings.
  return (
    <Sheet title={t('bj_title')} onClose={busy ? () => {} : onClose}>
      <DibSays className="frd-turn-says" size={84} art={<Dib pose="wave" size={84} />} text={t(friendsOn ? 'bj_lead_on' : 'bj_lead_off')} />
      {!friendsOn && (
        <>
          <label className="frd-name-label" htmlFor="bj-name">{t('name_label')}</label>
          <input id="bj-name" className="name-input frd-name-chunky" value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder={t('name_label')} />
        </>
      )}
      <ChunkyCard className="bj-sw-card">
        <div className="brd-sw-row2">
          <span className="v2tile t36 mint" aria-hidden="true"><Icon name="users" size={20} stroke={2.2} /></span>
          <span className="frd-row-mid"><b>{t('board_sw_friends')}</b><small>{t('bj_friends_sub')}</small></span>
          <button type="button" role="switch" aria-checked={friends} aria-label={t('board_sw_friends')} className={`switch${friends ? ' on' : ''}`} onClick={() => setFriends((v) => !v)}><i /></button>
        </div>
        <div className="brd-sw-row2">
          <span className="v2tile t36 butter" aria-hidden="true"><Icon name="chart" size={20} stroke={2.2} /></span>
          <span className="frd-row-mid"><b>{t('board_sw_global')}</b><small>{globalSub}</small></span>
          <button type="button" role="switch" aria-checked={global} aria-label={t('board_sw_global')} className={`switch${global ? ' on' : ''}`} onClick={() => setGlobal((v) => !v)}><i /></button>
        </div>
        <div className="brd-sw-row2">
          <span className="v2tile t36 coral" aria-hidden="true"><Icon name="sparkle" size={20} stroke={2.2} /></span>
          <span className="frd-row-mid"><b>{t('bj_level')}</b><small>{t(shareLvl ? 'bj_level_sub' : 'bj_level_off')}</small></span>
          <button type="button" role="switch" aria-checked={shareLvl} aria-label={t('bj_level')} className={`switch${shareLvl ? ' on' : ''}`} onClick={() => setShareLvl((v) => !v)}><i /></button>
        </div>
      </ChunkyCard>
      {refused && <p className="frd-quiet">{t('frd_sign_refused')}</p>}
      {err && <p className="frd-quiet">{t('frd_save_fail')}</p>}
      {busy && slow && !refused && !err && <p className="frd-quiet">{t('frd_connecting')}</p>}
      <ChunkyButton variant="primary" size={56} className="bj-join-btn" disabled={busy || nameMissing || (!friends && !global)} onClick={join}>
        {busy ? t('restake_waiting') : <>{t('bj_join')}{!friendsOn && <small>{t('bj_join_sub')}</small>}</>}
      </ChunkyButton>
      <ChunkyButton variant="secondary" size={56} disabled={busy} onClick={onClose}>{t('bj_not_now')}</ChunkyButton>
      {fromOffer && <button type="button" className="bj-never" disabled={busy} onClick={never}>{t('bj_never')}</button>}
      <p className="frd-note">{t('board_join_note')}</p>
    </Sheet>
  )
}

// Profile is back (register answered restored: true). Shown once; App.jsx renders it on the dibs:friends:back event.
export function ProfileBackSheet({ onClose }) {
  const { t, walletAddress } = useApp()
  const st = getState()
  const [n, setN] = useState(null)
  useEffect(() => { getFriends().then((f) => setN(f.friends?.length ?? 0)).catch(() => setN(null)) }, [])
  const line = n == null ? st?.name : t(n === 1 ? 'frd_back_line_one' : 'frd_back_line', { name: st?.name, n })
  return (
    <Sheet label={t('frd_back_title')} onClose={onClose}>
      <ChunkyCard className="frd-back">
        <AnimalAvatar choice={getAvatar()} address={walletAddress} size={72} hat={holidayHatOn()}
          fallback={st?.name ? <span className="prof-avatar" aria-hidden="true">{st.name.charAt(0).toUpperCase()}</span> : null} />
        <h3>{t('frd_back_title')}</h3>
        <p className="frd-back-line">{line}</p>
        <p className="frd-note">{t('frd_back_note')}</p>
      </ChunkyCard>
      <ChunkyButton variant="primary" size={52} onClick={onClose}>{t('redeem_continue')}</ChunkyButton>
    </Sheet>
  )
}

// Add by code: type a code, look it up, send an invite. Prefill from a ?friend link.
export function AddByCodeSheet({ prefill, onClose, onSent }) {
  const { t, toast } = useApp()
  const [code, setCode] = useState(() => String(prefill || '').toUpperCase())
  const [match, setMatch] = useState(null) // { id, name, seed, level?, rank? }
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const normalized = code.trim().toUpperCase().replace(/^DIBS-?/, '')
  const full = normalized ? `DIBS-${normalized}` : ''

  // Look up on a short debounce once the code looks complete (4 to 5 characters).
  useEffect(() => {
    setMatch(null); setErr(null)
    if (normalized.length < 4) return undefined
    let live = true
    const id = setTimeout(() => {
      lookup(full).then((m) => { if (live) setMatch(m) }).catch((e) => { if (live) { setMatch(null); if (e.friendsError !== 'BAD_CODE') setErr(e) } })
    }, 300)
    return () => { live = false; clearTimeout(id) }
  }, [normalized]) // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    setBusy(true); setErr(null)
    try { await sendInvite(full); toast(t('frd_invite_sent')); onSent?.() } catch (e) { setErr(e); setBusy(false) }
  }

  return (
    <Sheet title={t('frd_add_title')} onClose={busy ? () => {} : onClose}>
      <label className="frd-name-label" htmlFor="frd-code">{t('frd_code_label')}</label>
      <input id="frd-code" className="name-input frd-name-chunky frd-code-in" value={code} autoCapitalize="characters" autoCorrect="off" spellCheck={false}
        onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="DIBS-" />
      {match && (
        <ChunkyCard className="frd-match">
          <FriendAvatar avatar={match.avatar} name={match.name} size={40} className="frd-av" />
          <span className="frd-row-mid"><b>{match.name}</b>{match.level != null && <small>{t('frd_level_rank', { n: match.level, rank: t(`rank_${match.rank}`) })}</small>}</span>
        </ChunkyCard>
      )}
      {err && <p className="frd-quiet">{errMsg(t, err.friendsError)}</p>}
      <ChunkyButton variant="primary" size={52} disabled={busy || normalized.length < 4} onClick={send}>{t('frd_send_invite')}</ChunkyButton>
      <p className="frd-note">{t('frd_add_note', { name: match?.name || '' })}</p>
    </Sheet>
  )
}

// Share the invite: the code, where to type it, and the one-tap link that opens Dibs in Nimiq Pay (inviteText).
// The copy fallback reuses the code-copied wording.
export async function shareInvite(t, code, toast) {
  const text = inviteText(t, code)
  try { if (navigator.share) { await navigator.share({ text }); return } } catch { /* cancelled or unavailable */ }
  if (await copyText(text)) toast(t('done_copied'))
}
export async function copyCode(t, code, toast) { if (await copyText(code)) toast(t('done_copied')) }
