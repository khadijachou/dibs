// The wishlist (Profile > Wishlist): one row per hearted brand, a tap opens the brand the way the catalog does.
// Works with Friends off and with no Friends server. Shared to friends only through the existing sync.
// v1.4.3: gifts received. A friend who called dibs on a wish and marked it sent shows here as "Gifted, from {name}"
// with a "Say thanks" button. No amounts, no code: the code arrived by the giver's own message, outside Dibs.
// v1.7.1: a gift that carries a message or a banner becomes a card at the top (banner, message, brand row, Say thanks),
// with a privacy note under the list. A gift with neither stays the plain inline row, exactly as before.
import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { Header, Icon, BrandLogo } from '../components/ui.jsx'
import { ChunkyCard, ChunkyButton } from '../components/chunky.jsx'
import BrandSheet from '../components/BrandSheet.jsx'
import GiftBanner from '../components/GiftBanner.jsx'
import { brandByKey, useWishlist } from '../components/FriendsParts.jsx'
import { brandGrad } from '../lib/brands.js'
import { detailText } from '../lib/itemName.js'
import { toggle as toggleWish } from '../lib/wishlist.js'
import { enabled as friendsEnabled, isOn as friendsIsOn, getVis as friendsVis, syncQuiet, me as loadMe } from '../lib/friends.js'
import { sayThanks, sayThanksDirect, getGiftIn } from '../lib/gifts.js'
import { copyText } from '../lib/clipboard.js'
import { listGoals } from '../lib/goals.js'
import { markDailyOpen } from '../lib/quests.js'

// Show code (v1.7.3): for a gift the receiver opened in Dibs, the redemption is kept on this phone (lib/gifts.js
// dibs.giftsIn). A quiet "Show code" link reveals it again (the server has deleted its copy). No link: nothing shows.
function GiftCodeLink({ gift }) {
  const { t, toast } = useApp()
  const red = getGiftIn(gift)
  const [show, setShow] = useState(false)
  if (!red) return null
  const copy = async (text, key) => { if (text && (await copyText(text))) toast(t(key)) }
  if (!show) return <button type="button" className="txt-link gift-show-code" onClick={() => setShow(true)}>{t('frd_gift_show_code')}</button>
  return (
    <div className="gift-code-reveal">
      <button type="button" className="tk-code on" aria-label={t('done_copy')} onClick={() => copy(red.code || red.link, 'done_copied')}>{red.code || red.link}</button>
      {red.pin && (
        <>
          <span className="tk-label tk-label-pin">{t('done_pin')}</span>
          <button type="button" className="tk-code on" aria-label={t('done_pin')} onClick={() => copy(red.pin, 'done_pin_copied')}>{red.pin}</button>
        </>
      )}
    </div>
  )
}

// A received gift (state sent on the server), as a Dibs 2.0 ticket (part 19 ticket styles): a brand header strip on the
// brand gradient with a mint "Gifted" pill, then "Got it, from {name}", Say thanks -> Thanks sent, and the code reveal.
// Content, the Say thanks action and the reveal / copy (GiftCodeLink) are unchanged; only the shell is the 2.0 ticket.
function ReceivedGift({ gift }) {
  const { t } = useApp()
  const name = gift.from?.name || ''
  const b = brandByKey(gift.brandKey)
  const [thanked, setThanked] = useState(Boolean(gift.thanked))
  const [busy, setBusy] = useState(false)
  const say = async () => {
    setBusy(true)
    try { await (gift.kind === 'direct' ? sayThanksDirect(gift.giftId) : sayThanks(gift.brandKey)); setThanked(true) } catch { /* leave as is: the user can try again */ } finally { setBusy(false) }
  }
  return (
    <section className="ticket chunk-card wl-gift">
      <div className="wl-gift-top" style={b ? { background: brandGrad(b.key) } : undefined}>
        {b && <BrandLogo brand={b} className="wl-gift-logo" />}
        <span className="wl-gift-top-tx"><b>{b?.name || gift.brandKey}</b><small>{t('ob_gift')}</small></span>
        <span className="frd-pill frd-pill-mint wl-gift-pill">{t('frd_gift_gifted')}</span>
      </div>
      <div className="wl-gift-body">
        <span className="wl-gift-got">{t('frd_gift_got', { name })}</span>
        {thanked
          ? <span className="frd-gift-thx-done">{t('frd_gift_thanks_sent')}</span>
          : <button type="button" className="btn ghost wl-gift-thx" disabled={busy} onClick={say}>{t('frd_gift_say_thanks', { name })}</button>}
        <GiftCodeLink gift={gift} />
      </div>
    </section>
  )
}

// A received gift that carries a message or a banner (v1.7.1): a card with the banner, the message, a brand row
// ("From {name}" and the "Gifted" pill) and "Say thanks to {name}". Message with banner None: no banner strip. Banner
// without message: just the banner and the brand row.
function ReceivedGiftCard({ gift }) {
  const { t } = useApp()
  const name = gift.from?.name || ''
  const b = brandByKey(gift.brandKey)
  // The card value the giver chose to show (v1.7.6), next to the brand name, formatted like card values elsewhere.
  const valText = gift.value ? detailText(t, { itemDetail: gift.value }) : ''
  const [thanked, setThanked] = useState(Boolean(gift.thanked))
  const [busy, setBusy] = useState(false)
  const say = async () => {
    setBusy(true)
    try { await (gift.kind === 'direct' ? sayThanksDirect(gift.giftId) : sayThanks(gift.brandKey)); setThanked(true) } catch { /* leave as is: the user can try again */ } finally { setBusy(false) }
  }
  return (
    <section className="card gift-card">
      {gift.banner && <GiftBanner banner={gift.banner} />}
      {gift.message && <p className="gift-card-msg">{gift.message}</p>}
      <div className="gift-card-row">
        {b && <BrandLogo brand={b} className="frd-brand-logo" />}
        <span className="frd-row-mid"><b>{b?.name || gift.brandKey}{valText ? ` · ${valText}` : ''}</b><small>{t('frd_gift_from', { name })}</small></span>
        <span className="frd-pill frd-pill-mint">{t('frd_gift_gifted')}</span>
      </div>
      {thanked
        ? <span className="frd-gift-thx-done gift-card-thx">{t('frd_gift_thanks_sent')}</span>
        : <button type="button" className="btn ghost gift-card-thx" disabled={busy} onClick={say}>{t('frd_gift_say_thanks', { name })}</button>}
      <GiftCodeLink gift={gift} />
    </section>
  )
}

export default function Wishlist() {
  const { t, go, back, address } = useApp()
  const keys = useWishlist()
  const [open, setOpen] = useState(null) // brand key whose sheet is open
  const [gifts, setGifts] = useState([]) // received gifts (state sent) from GET /v1/me
  const brands = keys.map(brandByKey).filter(Boolean)
  const shared = friendsIsOn() && ['friends', 'everyone'].includes(friendsVis().wishlist)

  // Load received gifts once, only when Friends is on. On any failure the screen is exactly as today (no gifts).
  useEffect(() => {
    if (!friendsEnabled() || !friendsIsOn()) return undefined
    let live = true
    loadMe().then((r) => { if (live) setGifts(Array.isArray(r?.gifts) ? r.gifts : []) }).catch(() => { /* server unreachable: as today */ })
    return () => { live = false }
  }, [])
  // Direct gifts (v1.7.4) always show as cards at the top (they are not tied to my wishlist). Wishlist gifts with a
  // message or a banner become rich cards; every other received gift becomes a 2.0 ticket (ReceivedGift). Hearted
  // brands without a received gift become the gift-card tiles in the grid.
  const wishGifts = gifts.filter((g) => g.kind !== 'direct')
  const directGifts = gifts.filter((g) => g.kind === 'direct')
  const richWish = wishGifts.filter((g) => g.message || g.banner)
  const richBrands = new Set(richWish.map((g) => g.brandKey))
  const plainGifts = wishGifts.filter((g) => !richBrands.has(g.brandKey)) // received gifts shown as tickets (on or off my list)
  const giftedKeys = new Set(plainGifts.map((g) => g.brandKey))
  const tileBrands = brands.filter((b) => !richBrands.has(b.key) && !giftedKeys.has(b.key)) // hearted brands shown as tiles
  const giftNoteName = richWish.find((g) => g.message)?.from?.name || ''

  const openBrand = (b) => { markDailyOpen({ k: 'brand', chip: b.chip }, listGoals(address)); setOpen(b.key) }
  const sheetBrand = brandByKey(open)
  const pick = (region, itemId) => { const brandKey = sheetBrand.key; setOpen(null); go('plan', { brandKey, region, itemId }) }
  const remove = (key) => {
    toggleWish(key)
    const v = friendsVis().wishlist
    if (friendsIsOn() && (v === 'friends' || v === 'everyone')) syncQuiet(address)
  }

  const footer = (
    <ChunkyCard className="wl-note">
      <span className="v2tile t32 mint" aria-hidden="true"><Icon name="eye" size={18} stroke={2.2} /></span>
      <p className="wl-note-tx">
        {t(shared ? 'frd_wl_foot_shared' : 'frd_wl_foot_only')}
        {friendsEnabled() && friendsIsOn() && (
          <>{' '}<button type="button" className="wl-note-change" onClick={() => go('friendProfile', { me: true })}>{t('frd_wl_change')}</button></>
        )}
      </p>
    </ChunkyCard>
  )

  const isEmpty = tileBrands.length === 0 && richWish.length === 0 && plainGifts.length === 0 && directGifts.length === 0

  return (
    <>
      <Header onBack={back} />
      <main className="screen">
        <h2 className="title">{t('frd_item_wishlist')}</h2>

        {isEmpty ? (
          <>
            <ChunkyCard className="frd-empty2 wl-empty2">
              <span className="v2tile t36 coral frd-empty2-ic" aria-hidden="true"><Icon name="heart" size={24} /></span>
              <b>{t('frd_wl_empty_title')}</b>
              <p className="small">{t('frd_wl_empty_sub')}</p>
              <ChunkyButton className="wl-empty-browse" onClick={() => go('catalog')}>{t('frd_wl_browse')}</ChunkyButton>
            </ChunkyCard>
            {footer}
          </>
        ) : (
          <>
            {tileBrands.length > 0 && (
              <section className="wl-grid">
                {tileBrands.map((b) => (
                  <div className="wl-tile-wrap" key={b.key}>
                    <button type="button" className="wl-tile" style={{ background: brandGrad(b.key) }} onClick={() => openBrand(b)}>
                      <BrandLogo brand={b} className="wl-tile-logo" />
                      <span className="wl-tile-bot"><b className="wl-tile-name">{b.name}</b><span className="wl-tile-sub">{t('ob_gift')}</span></span>
                    </button>
                    <button type="button" className="wl-tile-heart" aria-pressed="true"
                      aria-label={t('frd_wl_remove', { brand: b.name })} onClick={() => remove(b.key)}>
                      <span className="wl-tile-heart-ic" aria-hidden="true"><Icon name="heartFilled" size={16} /></span>
                    </button>
                  </div>
                ))}
              </section>
            )}
            {directGifts.map((g) => <ReceivedGiftCard key={g.giftId} gift={g} />)}
            {richWish.map((g) => <ReceivedGiftCard key={g.brandKey} gift={g} />)}
            {plainGifts.map((g) => <ReceivedGift key={g.brandKey} gift={g} />)}
            {richWish.some((g) => g.message) && <p className="frd-private frd-wl-foot gift-note-line">{t('frd_gift_msg_note', { name: giftNoteName })}</p>}
            {footer}
          </>
        )}
      </main>
      {sheetBrand && <BrandSheet brand={sheetBrand} onClose={() => setOpen(null)} onPick={pick} />}
    </>
  )
}
