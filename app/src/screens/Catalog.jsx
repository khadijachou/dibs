import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo, Header, Icon, Notice } from '../components/ui.jsx'
import { ChunkyCard, DibSays } from '../components/chunky.jsx'
import { Dib } from '../components/Dib.jsx'
import { CHIP_ICONS, CHIPS, brandEdge, brandGrad, catalogBrands, filterBrands } from '../lib/brands.js'
import { catalogFromServer, catalogLoaded, refreshCatalog } from '../lib/catalog.js'
import { useCatalogReady } from '../lib/useCatalog.js'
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

// Keep the active chip inside the scrolling row (horizontal only, never the page) when it changes.
function useChipInView(active) {
  const row = useRef(null)
  useEffect(() => {
    const r = row.current
    const el = r?.querySelector('.catc-chip.on')
    if (!r || !el) return
    const left = el.offsetLeft - r.offsetLeft
    const right = left + el.offsetWidth
    if (left < r.scrollLeft) r.scrollLeft = left - 8
    else if (right > r.scrollLeft + r.clientWidth) r.scrollLeft = right - r.clientWidth + 8
  }, [active])
  return row
}

// The catalogue's search field and category chips (Catalog, Add a preference). Counts come from `brands`.
// Dibs 2.0 part 15: the placeholder is plural (cat_search_one / cat_search_other). The input stays 16 px (a form field:
// iOS zooms the page on focus below 16 px), so "Inter 15" is honoured by the box, not the typed text.
export function BrandSearch({ brands, q, onQ }) {
  const { t } = useApp()
  const label = t(brands.length === 1 ? 'cat_search_one' : 'cat_search_other', { count: brands.length })
  return (
    <label className="cat-search">
      <Icon name="search" size={18} />
      <input type="search" value={q} onChange={(e) => onQ(e.target.value)} placeholder={label}
        aria-label={label} autoComplete="off" enterKeyHint="search" />
    </label>
  )
}

// v1.8.0: a butter "new" dot on the AI & Tools chip until it is first opened (dibs.chipNew180). The chip itself only
// shows once a visible brand uses it (usedChips), so the dot never shows while every AI & Tools brand is pending.
// (v1.6.0 did the same for the Electronics chip, dibs.chipNew160.)
const NEW_CHIP = 'tools'
const NEW_CHIP_KEY = 'dibs.chipNew180'
const newChipSeen = () => { try { return localStorage.getItem(NEW_CHIP_KEY) === '1' } catch { return false } }

// Dibs 2.0 part 15: the category chips are chunky buttons (40 px, 2 px border, a solid bottom edge). Each chip except
// "All" carries its category's 16 px icon (CHIP_ICONS). Selected = coral with a #B02A10 edge and cream text. The row
// scrolls sideways, never wraps, and keeps the active chip in view.
export function BrandChips({ brands, chip, onChip }) {
  const { t } = useApp()
  const usedChips = CHIPS.filter((c) => brands.some((b) => b.chip === c))
  const [seen, setSeen] = useState(newChipSeen)
  useEffect(() => {
    if (chip !== NEW_CHIP || seen) return
    setSeen(true)
    try { localStorage.setItem(NEW_CHIP_KEY, '1') } catch { /* private mode: the dot goes for this session only */ }
  }, [chip, seen])
  const row = useChipInView(chip)
  const chipBtn = (c, label, icon) => (
    <button type="button" key={c} className={`catc-chip${chip === c ? ' on' : ''}`} aria-pressed={chip === c} onClick={() => { if (c !== chip) onChip(c) }}>
      {icon && <span className="catc-ic" aria-hidden="true"><Icon name={icon} size={16} stroke={2.2} /></span>}
      <span>{label}{c === NEW_CHIP && !seen && <><i className="cat-new" aria-hidden="true" /><span className="sr-only"> · {t('chip_new')}</span></>}</span>
    </button>
  )
  return (
    <div className="catc" role="group" ref={row}>
      {chipBtn('all', t('chip_all', { count: brands.length }), null)}
      {usedChips.map((c) => chipBtn(c, t('chip_' + c), CHIP_ICONS[c]))}
    </div>
  )
}

// A brand as a gift card (Dibs 2.0 part 15): the logo on its white plate at top left, the Code / Link tag and the
// wishlist heart at top right, the name (up to two lines) and lowest price at the bottom. The brand's own background and
// text colour never change; a solid bottom edge (brandEdge) in the brand's dark shade gives the chunky look. A tap opens
// the sheet. The heart is a sibling button, not nested in the tile, so a tap on it never navigates.
export function GiftTile({ brand, big = false, style, onOpen, hearted = false, onHeart }) {
  const { t } = useApp()
  return (
    <div className={`gtile-wrap${big ? ' big' : ''}${brand.soldOut ? ' so' : ''}`} style={style}>
      <button type="button" className={`gtile${big ? ' big' : ''}`} aria-haspopup="dialog"
        style={{ background: brandGrad(brand.key), '--tile-edge': brandEdge(brand.key) }} onClick={() => onOpen(brand)}>
        <i className="gift-sheen" aria-hidden="true" />
        <span className="gtile-top">
          <BrandLogo brand={brand} />
          {brand.delivers && <span className="gtile-pill">{t(`dlv_short_${brand.delivers}`)}</span>}
        </span>
        <span className="gtile-bot">
          <b>{brand.name}</b>
          {/* Sold out for now: the price line becomes a small dark pill; the tile greys (so.css). */}
          {brand.soldOut ? <span className="so-tag">{t('so_tag')}</span> : <span>{fromText(t, brand)}</span>}
        </span>
      </button>
      {onHeart && (
        <button type="button" className="gtile-heart" aria-pressed={hearted}
          aria-label={t(hearted ? 'frd_wl_remove' : 'frd_wl_add', { brand: brand.name })} onClick={() => onHeart(brand)}>
          <span className="gtile-heart-ic" aria-hidden="true"><Icon name={hearted ? 'heartFilled' : 'heart'} size={16} /></span>
        </button>
      )}
    </div>
  )
}

// v1.11.1 part 2 "Occasions": between the title and the search, three tiles that preset a goal's date and tag it.
// gift / birthday / holidays. Holidays is hidden off-season (holidaysDate null). Once one is tapped (or set by a
// promo banner, part 3) the row becomes a single bar with an × to clear; the user then picks a brand and value as
// today and the chosen occasion rides to Plan. Only on the "All" chip with an empty search, never in Change or Move.
// Dibs 2.0 part 15: each tile is a ChunkyCard with a 38 px icon tile (gift coral, birthday butter, holidays mint).
const OCC_TILES = [
  { kind: 'gift', name: 'occ_gift', sub: 'occ_gift_sub', icon: 'gift' },
  { kind: 'birthday', name: 'occ_bday', sub: 'occ_bday_sub', icon: 'sparkle' },
  { kind: 'holidays', name: 'occ_hol', sub: 'occ_hol_sub', icon: 'calendar' },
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
          <ChunkyCard as="button" type="button" key={o.kind} className="occ-tile2" onClick={() => onPick(o.kind)}>
            <span className={`occ-ic occ-ic-${o.kind}`} aria-hidden="true"><Icon name={o.icon} size={20} stroke={2.2} /></span>
            <span className="occ-tile-tx"><b>{t(o.name)}</b><span>{t(o.sub, o.kind === 'holidays' ? { date: holDate } : {})}</span></span>
          </ChunkyCard>
        )))}
      </div>
    </section>
  )
}

// The Dib line under the title. "card value" is coral where that phrase appears verbatim in the active language
// (cat_sub). change_sub and other subs have no such phrase, so they show plain.
const CORAL_VALUE = { en: 'card value', fr: 'la valeur de la carte', es: 'el valor de la tarjeta' }
function catDibText(sub, lang) {
  const word = CORAL_VALUE[lang] || CORAL_VALUE.en
  const i = sub.indexOf(word)
  if (i < 0) return sub
  return <>{sub.slice(0, i)}<b>{word}</b>{sub.slice(i + word.length)}</>
}

// The one catalogue: Goals > New goal and See all, Move > A new goal, Change card, More > Catalogue.
// A tile opens the brand sheet; its button starts the goal on Plan, on the value picked on the sheet (v1.1.8).
// moveFrom: opened from Move > "A new goal"; passed on to Plan and then to the new goal.
// changeFor: a goal id whose card is no longer available (components/CardIssue.jsx); Plan then swaps that goal's card.
export default function Catalog({ moveFrom = null, changeFor = null, chip: initialChip = null, occasion = null, openBrand = null, openRegion = null }) {
  const { t, go, back, canGoBack, address } = useApp()
  const reduced = useReducedMotion()
  const { loaded } = useCatalogReady() // 2.1.3: the catalogue loads after Home; show a loading state, not the fallback
  const brands = catalogBrands()
  const [chip, setChip] = useState(() => (CHIPS.includes(initialChip) ? initialChip : 'all')) // initial category (Quest of the week)
  const [q, setQ] = useState('')
  // openBrand: a brand key to open the Card sheet on at once (a collection "not yet" stamp, 2.0.2); ignored if unknown.
  const [open, setOpen] = useState(() => (openBrand && brands.some((b) => b.key === openBrand) ? openBrand : null))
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
  // Popular row leaves sold-out brands out (they would push in-stock ones away); they still show in the grid and search.
  const popular = POPULAR.map((k) => brands.find((b) => b.key === k && !b.soldOut)).filter(Boolean)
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
  // v2.1 "Get it now": buy the picked card now (no goal), reusing Redeem in instant mode. Never in Change or Move.
  const instant = (region, itemId) => {
    const brandKey = sheetBrand.key
    setOpen(null)
    go('redeem', { instant: true, brandKey, region, itemId })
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
        <div className="cat-head">
          <h2 className="title cat-h1">{t('cat_title')}</h2>
          <DibSays className="cat-dib" layout="side" size={70} art={<Dib pose="plan" size={70} />}
            text={catDibText(t(changeFor ? 'change_sub' : 'cat_sub'), t.lang)} />
        </div>
        {!loaded ? (
          // 2.1.3: the catalogue loads after Home is fresh. While it loads, a light spinner instead of the three-value
          // fallback list; the real tiles (or, if the load finished and failed, the fallback and its offline notice) show
          // the moment loadCatalog resolves (useCatalogReady re-renders this screen).
          <div className="cat-loading" role="status">
            <span className="cat-loading-sp" aria-hidden="true" />
            <p className="small center">{t('cat_loading')}</p>
          </div>
        ) : (
          <>
            {!changeFor && !moveFrom && chip === 'all' && !query && (
              <OccasionRow occ={occ} onPick={pickOccasion} onClear={() => setOcc(null)} />
            )}
            <BrandSearch brands={brands} q={q} onQ={setQ} />
            {!query && chip === 'all' && popular.length > 0 && (
              <section className="cat-pop">
                <div className="sec-head cat-pop-head"><h3>{t('cat_popular')}</h3><span>{t('cat_pop_region')}</span></div>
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
          </>
        )}
        {/* Dibs 2.0 part 15: the "where the cards come from" footer is one ChunkyCard. */}
        <ChunkyCard as="section" className="cat-source">
          <div className="cat-source-head">
            <img className="cat-source-logo" src="/logos/bittrefill.png" alt="" aria-hidden="true" />
          </div>
          <p>{t('cat_src_body')}</p>
          {/* v1.0.9: an "i" in a circle before the sentence, aligned with its first line; the text wraps beside it. */}
          <p className="cat-source-legal">
            <svg className="cat-source-i" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" /><path d="M12 11v6" /><path d="M12 7.5v.01" />
            </svg>
            <span>{t('cat_src_legal')}</span>
          </p>
        </ChunkyCard>
      </main>
      {sheetBrand && <BrandSheet brand={sheetBrand} onClose={() => setOpen(null)} onPick={pick} changeGoal={changeGoal} occasion={!changeFor && !moveFrom ? occ : null} onInstant={!changeFor && !moveFrom ? instant : null} initialRegion={sheetBrand.key === openBrand ? openRegion : null} />}
    </>
  )
}
