import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo, Header, Icon, Notice } from '../components/ui.jsx'
import { CHIPS, brandGrad, catalogBrands, filterBrands } from '../lib/brands.js'
import { catalogFromServer, catalogLoaded, refreshCatalog } from '../lib/catalog.js'
import { getGoal, listGoals } from '../lib/goals.js'
import { markDailyOpen } from '../lib/quests.js'
import { fromText } from '../lib/itemName.js'
import { useReducedMotion } from '../components/UnlockTimer.jsx'
import BrandSheet from '../components/BrandSheet.jsx'
import { useWishlist } from '../components/FriendsParts.jsx'
import { toggle as toggleWish } from '../lib/wishlist.js'
import { enabled as friendsEnabled, isOn as friendsIsOn, getVis as friendsVis, loadFriends, syncQuiet } from '../lib/friends.js'
import OccasionArt from '../components/OccasionArt.jsx'
import { orderByPicks, readObCats } from '../lib/obCats.js'
import { OCCASIONS, holidaysDate } from '../lib/occasions.js'
import { fmtDate } from '../lib/format.js'

// Entrance stagger: 40 ms per tile, never more than 400 ms for the last one.
const STAGGER_MS = 40
const STAGGER_MAX_MS = 400

// The Popular row, in this order (a brand missing from the live catalogue is skipped).
const POPULAR = ['netflix', 'playstation', 'airbnb', 'starbucks']

// Category chip highlight. It lives inside the active chip (inset 0), so at rest it covers that chip exactly,
// whatever the fonts, language or screen width; nothing is measured ahead of time. On a switch it slides from the
// previous chip with a transform-only Web Animation (FLIP: both rects read at tap time). Reduced motion: no slide.
const SLIDE_MS = 280
export function useChipSlide(active, reduced) {
  const hl = useRef(null)
  const from = useRef(null)
  const remember = () => { from.current = hl.current?.getBoundingClientRect() || null }
  useLayoutEffect(() => {
    const el = hl.current
    const a = from.current
    from.current = null
    // Keep the whole active chip inside the scrolling row (horizontal only, never the page).
    const chipEl = el?.parentElement
    const row = chipEl?.parentElement
    if (chipEl && row) {
      const left = chipEl.offsetLeft - row.offsetLeft
      const right = left + chipEl.offsetWidth
      if (left < row.scrollLeft) row.scrollLeft = left - 8
      else if (right > row.scrollLeft + row.clientWidth) row.scrollLeft = right - row.clientWidth + 8
    }
    if (!el || !a || reduced || typeof el.animate !== 'function') return
    const b = el.getBoundingClientRect()
    if (!b.width) return
    el.animate(
      [{ transform: `translateX(${a.left - b.left}px) scaleX(${a.width / b.width})` }, { transform: 'none' }],
      { duration: SLIDE_MS, easing: 'cubic-bezier(.2, .8, .2, 1)' },
    )
  }, [active, reduced])
  return { hl, remember }
}

// The catalogue's search field and category chips (Catalog, Add a preference). Counts come from `brands`.
export function BrandSearch({ brands, q, onQ }) {
  const { t } = useApp()
  return (
    <label className="cat-search">
      <Icon name="search" size={18} />
      <input type="search" value={q} onChange={(e) => onQ(e.target.value)} placeholder={t('cat_search', { count: brands.length })}
        aria-label={t('cat_search', { count: brands.length })} autoComplete="off" enterKeyHint="search" />
    </label>
  )
}

// v1.8.0: a butter "new" dot on the AI & Tools chip until it is first opened (dibs.chipNew180). The chip itself only
// shows once a visible brand uses it (usedChips), so the dot never shows while every AI & Tools brand is pending.
// (v1.6.0 did the same for the Electronics chip, dibs.chipNew160.)
const NEW_CHIP = 'tools'
const NEW_CHIP_KEY = 'dibs.chipNew180'
const newChipSeen = () => { try { return localStorage.getItem(NEW_CHIP_KEY) === '1' } catch { return false } }

export function BrandChips({ brands, chip, onChip }) {
  const { t } = useApp()
  const reduced = useReducedMotion()
  const usedChips = CHIPS.filter((c) => brands.some((b) => b.chip === c))
  const [seen, setSeen] = useState(newChipSeen)
  useEffect(() => {
    if (chip !== NEW_CHIP || seen) return
    setSeen(true)
    try { localStorage.setItem(NEW_CHIP_KEY, '1') } catch { /* private mode: the dot goes for this session only */ }
  }, [chip, seen])
  const slide = useChipSlide(chip, reduced)
  const pickChip = (c) => { if (c === chip) return; slide.remember(); onChip(c) }
  const chipBtn = (c, label) => (
    <button type="button" key={c} className={`cat${chip === c ? ' on' : ''}`} aria-pressed={chip === c} onClick={() => pickChip(c)}>
      {chip === c && <i className="cat-hl" ref={slide.hl} aria-hidden="true" />}
      <span>{label}{c === NEW_CHIP && !seen && <><i className="cat-new" aria-hidden="true" /><span className="sr-only"> · {t('chip_new')}</span></>}</span>
    </button>
  )
  return (
    <div className="cats hl" role="group">
      {chipBtn('all', t('chip_all', { count: brands.length }))}
      {usedChips.map((c) => chipBtn(c, t('chip_' + c)))}
    </div>
  )
}

// A brand as a gift card: logo and delivery pill on top, name and lowest price at the bottom. A tap opens the sheet.
// The heart (bottom right) toggles the wishlist; it is a sibling button, not nested in the tile, and never navigates.
export function GiftTile({ brand, big = false, style, onOpen, hearted = false, onHeart }) {
  const { t } = useApp()
  return (
    <div className={`gtile-wrap${big ? ' big' : ''}`} style={style}>
      <button type="button" className={`gtile${big ? ' big' : ''}`} aria-haspopup="dialog"
        style={{ background: brandGrad(brand.key) }} onClick={() => onOpen(brand)}>
        <i className="gift-sheen" aria-hidden="true" />
        <span className="gtile-top">
          <BrandLogo brand={brand} />
          {brand.delivers && <span className="gtile-pill">{t(`dlv_short_${brand.delivers}`)}</span>}
        </span>
        <span className="gtile-bot">
          <b>{brand.name}</b>
          <span>{fromText(t, brand)}</span>
        </span>
      </button>
      {onHeart && (
        <button type="button" className="gtile-heart" aria-pressed={hearted}
          aria-label={t(hearted ? 'frd_wl_remove' : 'frd_wl_add', { brand: brand.name })} onClick={() => onHeart(brand)}>
          <span className="gtile-heart-ic" aria-hidden="true"><Icon name={hearted ? 'heartFilled' : 'heart'} size={18} /></span>
        </button>
      )}
    </div>
  )
}

// v1.11.1 part 2 "Occasions": between the title and the search, three tiles that preset a goal's date and tag it.
// gift / birthday / holidays. Holidays is hidden off-season (holidaysDate null). Once one is tapped (or set by a
// promo banner, part 3) the row becomes a single bar with an × to clear; the user then picks a brand and value as
// today and the chosen occasion rides to Plan. Only on the "All" chip with an empty search, never in Change or Move.
const OCC_TILES = [
  { kind: 'gift', name: 'occ_gift', sub: 'occ_gift_sub' },
  { kind: 'birthday', name: 'occ_bday', sub: 'occ_bday_sub' },
  { kind: 'holidays', name: 'occ_hol', sub: 'occ_hol_sub' },
]
function OccasionRow({ occ, onPick, onClear }) {
  const { t, lang } = useApp()
  const hd = holidaysDate()
  const holDate = hd ? fmtDate(hd, lang) : null
  if (occ) {
    const name = occ === 'holidays' ? 'occ_hol' : occ === 'birthday' ? 'occ_bday' : 'occ_gift'
    const line = occ === 'holidays' && holDate ? t('occ_pick_hol', { date: holDate })
      : occ === 'birthday' ? t('occ_pick_bday') : t('occ_pick')
    return (
      <div className="occ-bar">
        <span className="occ-bar-art" aria-hidden="true"><OccasionArt kind={occ} size="small" /></span>
        <span className="occ-bar-tx"><b>{t(name)}</b><span>{line}</span></span>
        <button type="button" className="occ-bar-x" aria-label={t('occ_clear')} onClick={onClear}>
          <Icon name="close" size={18} stroke={2} />
        </button>
      </div>
    )
  }
  return (
    <section className="occ-sec">
      <h3 className="occ-title">{t('occ_title')}</h3>
      <div className="occ-row">
        {OCC_TILES.map((o) => (o.kind === 'holidays' && !holDate ? null : (
          <button type="button" key={o.kind} className="occ-tile" onClick={() => onPick(o.kind)}>
            <span className="occ-tile-art" aria-hidden="true"><OccasionArt kind={o.kind} size="tile" /></span>
            <span className="occ-tile-tx"><b>{t(o.name)}</b><span>{t(o.sub, o.kind === 'holidays' ? { date: holDate } : {})}</span></span>
          </button>
        )))}
      </div>
    </section>
  )
}

// The one catalogue: Goals > New goal and See all, Move > A new goal, Change card, More > Catalogue.
// A tile opens the brand sheet; its button starts the goal on Plan, on the value picked on the sheet (v1.1.8).
// moveFrom: opened from Move > "A new goal"; passed on to Plan and then to the new goal.
// changeFor: a goal id whose card is no longer available (components/CardIssue.jsx); Plan then swaps that goal's card.
export default function Catalog({ moveFrom = null, changeFor = null, chip: initialChip = null, occasion = null }) {
  const { t, go, back, canGoBack, address } = useApp()
  const reduced = useReducedMotion()
  const brands = catalogBrands()
  const [chip, setChip] = useState(() => (CHIPS.includes(initialChip) ? initialChip : 'all')) // initial category (Quest of the week)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null) // brand key whose sheet is open
  // v1.11.1 part 2: the chosen occasion, seeded from the prop (a promo banner can set holidays, part 3), set by a tile
  // tap, cleared by the bar's ×. It rides to Plan on the brand pick; never shown in Change or Move.
  const [occ, setOcc] = useState(() => (OCCASIONS.includes(occasion) && !changeFor && !moveFrom ? occasion : null))
  // Whether the gift tile opens the Friends list: Friends on and at least one friend (read once, quietly).
  const [hasFriends, setHasFriends] = useState(false)
  useEffect(() => {
    if (!(friendsEnabled() && friendsIsOn())) return undefined
    let live = true
    loadFriends().then((d) => { if (live) setHasFriends((d?.friends?.length || 0) > 0) }).catch(() => { /* no friends list: gift is chosen like the others */ })
    return () => { live = false }
  }, [])
  const pickOccasion = (kind) => {
    if (kind === 'gift' && friendsIsOn() && hasFriends) { go('friends'); return } // the gift flow runs from a friend's profile
    setOcc(kind)
  }
  const query = q.trim()
  // The "All" view leads with the categories picked during onboarding (dibs.ob.cats); the chips row, the Popular row
  // and every other view keep their usual order (lib/obCats.js).
  const filtered = filterBrands(brands, { q, chip })
  const shown = chip === 'all' ? orderByPicks(filtered, readObCats()) : filtered
  const popular = POPULAR.map((k) => brands.find((b) => b.key === k)).filter(Boolean)
  // Wishlist hearts: toggle locally, and only push to the Friends server when Wishlist is shared (friends/everyone).
  const wished = useWishlist()
  const onHeart = (brand) => {
    toggleWish(brand.key)
    const v = friendsVis().wishlist
    if (friendsIsOn() && (v === 'friends' || v === 'everyone')) syncQuiet(address)
  }
  // daily quests: Browse the catalog, and Look at a brand in {category}, complete when a brand sheet opens from here.
  const openSheet = (b) => { markDailyOpen({ k: 'brand', chip: b.chip }, listGoals(address)); setOpen(b.key) }
  const sheetBrand = brands.find((b) => b.key === open)
  // Change card: the sheet opens on this goal's own card version (lib/version.js startVersion), not the brand default.
  const changeGoal = changeFor ? getGoal(address, changeFor) : null
  const pick = (region, itemId) => {
    const brandKey = sheetBrand.key
    setOpen(null)
    go('plan', { brandKey, region, itemId, moveFrom, changeFor, occasion: occ || undefined })
  }
  // The server could not be reached: only the three-value fallback is showing. One quiet notice with a retry, above the
  // tiles. A successful retry fills the catalogue, catalogFromServer() turns true and the notice goes.
  const [retrying, setRetrying] = useState(false)
  const [, setTick] = useState(0)
  const offline = catalogLoaded() && !catalogFromServer()
  const onRetry = async () => {
    if (retrying) return
    setRetrying(true)
    try { await refreshCatalog() } catch { /* still down: the notice stays */ }
    setRetrying(false)
    setTick((n) => n + 1)
  }

  return (
    <>
      <Header onBack={canGoBack ? back : undefined} />
      <main className="screen">
        <div>
          <h2 className="title">{t('cat_title')}</h2>
          <p className="sub" style={{ marginTop: 6 }}>{t(changeFor ? 'change_sub' : 'cat_sub')}</p>
        </div>
        {!changeFor && !moveFrom && chip === 'all' && !query && (
          <OccasionRow occ={occ} onPick={pickOccasion} onClear={() => setOcc(null)} />
        )}
        <BrandSearch brands={brands} q={q} onQ={setQ} />
        {!query && chip === 'all' && popular.length > 0 && (
          <section className="cat-pop">
            <div className="sec-head"><h3>{t('cat_popular')}</h3></div>
            <div className="pop-row">
              {popular.map((b) => <GiftTile key={b.key} brand={b} big onOpen={openSheet} hearted={wished.includes(b.key)} onHeart={onHeart} />)}
            </div>
          </section>
        )}
        <BrandChips brands={brands} chip={chip} onChip={setChip} />
        {offline && (
          <Notice tone="info" title={t('cat_offline')}
            actions={[{ label: retrying ? t('loading_short') : t('retry'), onClick: onRetry }]} />
        )}
        {shown.length === 0 ? (
          <p className="small center cat-none">{t('cat_none', { q: query })}</p>
        ) : (
          // key: a new grid per category, so the entrance plays on first load and on each switch, never on scroll.
          <div className={`grid gift-grid${reduced ? '' : ' enter'}`} key={chip}>
            {shown.map((b, i) => (
              <GiftTile key={b.key} brand={b} onOpen={openSheet} hearted={wished.includes(b.key)} onHeart={onHeart} style={{ '--delay': `${Math.min(i * STAGGER_MS, STAGGER_MAX_MS)}ms` }} />
            ))}
          </div>
        )}
        <section className="cat-source">
          <div className="cat-source-head">
            <img className="cat-source-logo" src="/logos/bittrefill.png" alt="" aria-hidden="true" />
          </div>
          <p>{t('cat_src_body')}</p>
          {/* v1.0.9: an "i" in a circle before the sentence, aligned with its first line; the text wraps beside it. */}
          <p className="cat-source-legal">
            <svg className="cat-source-i" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" /><path d="M12 11v6" /><path d="M12 7.5v.01" />
            </svg>
            <span>{t('cat_src_legal')}</span>
          </p>
        </section>
      </main>
      {sheetBrand && <BrandSheet brand={sheetBrand} onClose={() => setOpen(null)} onPick={pick} changeGoal={changeGoal} />}
    </>
  )
}
