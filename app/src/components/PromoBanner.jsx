import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { CHIPS, catalogBrands } from '../lib/brands.js'
import { fullPhoto } from '../lib/promoPhotos.js'
import { holidaySlideOn, labHolidayNow } from '../lib/season.js'
import { holidaysDate } from '../lib/occasions.js'
import HolidaySlideArt from './HolidaySlideArt.jsx'

// Home: a swipeable banner of things you can call dibs on. Each slide is a finished picture from src/assets/promo/
// (photo, faded film look and brand logo baked in, 1200x675), with one line, "Call dibs on {brand}" and a
// "Saved in NIM" badge as live text on top (3 languages). Tap opens the brand sheet. The slide photos come from the
// one source (lib/promoPhotos.js fullPhoto), shared with the catalogue cards.
// Pool = every catalogue brand with a picture <brand key>.jpg (or .webp) AND a promo_<key> line below.
// Each launch shows one slide per category, picked at random. Auto-advances every 5 s, pauses while touched;
// reduced motion: no auto-advance.
// Brands that have a promo_<key> line in every language.
const LINES = ['steam', 'playstation', 'xbox', 'airbnb', 'hotels', 'flightgift', 'uber', 'netflix', 'disney', 'ubereats', 'doordash', 'starbucks', 'amazon', 'apple', 'bestbuy', 'nintendo', 'googleplay', 'roblox', 'fortnite', 'valorant', 'riot', 'discord', 'handm', 'nike', 'twitch', 'burgerking', 'currys', 'mediamarkt', 'fnacdarty', 'electrodepot', 'slot', 'samsung', 'bolt', 'chatgpt', 'surfshark', 'exitlag', 'gworkspace', 'msoffice', 'minecraft', 'ea', 'hulu', 'dominos', 'walmart', 'adidas', 'zalando', 'flixbus', 'lyft']

const NimiqHex = () => (
  <svg viewBox="0 0 27 24" width="11" height="11" aria-hidden="true">
    <path fill="currentColor" d="M26.6991 10.875L21.0741 1.125C20.6691 0.4275 19.9266 0 19.1241 0H7.87414C7.07164 0 6.32914 0.4275 5.92789 1.125L0.302891 10.875C-0.0983594 11.5725 -0.0983594 12.4275 0.302891 13.125L5.92789 22.875C6.32914 23.5725 7.07164 24 7.87414 24H19.1241C19.9266 24 20.6691 23.5725 21.0704 22.875L26.6954 13.125C27.1004 12.4275 27.1004 11.5725 26.6991 10.875Z" />
  </svg>
)

// One slide per category (lib/brands.js chip), at random, in the CHIPS order so the slides always mix.
export function pickSlides(brands) {
  const pool = brands.filter((b) => fullPhoto(b.key) && LINES.includes(b.key))
  return CHIPS.map((c) => {
    const opts = pool.filter((b) => b.chip === c)
    return opts.length ? opts[Math.floor(Math.random() * opts.length)] : null
  }).filter(Boolean)
}

// slides: the brand slides to show. Omitted (the hub) it picks its own, one per category, once per mount. The empty
// Home (Dibs 2.0 part 5) owns the pick and passes it in, so Popular picks can avoid the same brands; the picking logic
// is unchanged either way.
export default function PromoBanner({ onOpen, slides: slidesProp = null }) {
  const { t, go } = useApp()
  const brands = catalogBrands()
  const ownSlides = useMemo(() => pickSlides(brands), [brands.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const slides = slidesProp ?? ownSlides
  // v1.11.1 part 3 "Holiday slide": from 11 to 24 December (or when the Lab forces it) one extra slide comes FIRST; the
  // brand slides keep their order and count. labHolidayNow pretends it is 11 December so holidaySlideOn and the tap's
  // holidaysDate read the same forced day.
  const labNow = labHolidayNow()
  const now = labNow ?? undefined
  const holiday = holidaySlideOn(labNow ?? Date.now())
  const count = slides.length + (holiday ? 1 : 0)
  // The tap opens the catalog with the holidays occasion chosen (part 2); off-season (holidaysDate null) the plain catalog.
  const openHoliday = () => go('catalog', holidaysDate(now) ? { occasion: 'holidays' } : {})
  const ref = useRef(null)
  const hold = useRef(false)
  const [cur, setCur] = useState(0)
  useEffect(() => {
    let reduced = false
    try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { /* old browser */ }
    if (reduced || count < 2) return
    const id = setInterval(() => {
      const el = ref.current
      if (!el || hold.current) return
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % count
      el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
    }, 5000)
    return () => clearInterval(id)
  }, [count])
  if (!count) return null
  const onScroll = () => { const el = ref.current; if (el) setCur(Math.round(el.scrollLeft / el.clientWidth)) }
  // The title "Holiday gifts, saved in NIM." breaks after the comma, on two lines, in every language (one comma each).
  const holText = t('hol_slide')
  const comma = holText.indexOf(',')
  const holLine1 = comma >= 0 ? holText.slice(0, comma + 1) : holText
  const holLine2 = comma >= 0 ? holText.slice(comma + 1).trim() : ''
  return (
    <section className="promo" aria-roledescription="carousel" aria-label={t('promo_label')}>
      <div className="promo-track" ref={ref} onScroll={onScroll}
        onPointerDown={() => { hold.current = true }} onPointerUp={() => { hold.current = false }} onPointerLeave={() => { hold.current = false }}>
        {holiday && (
          <button type="button" key="__holiday" className="promo-slide promo-hol" onClick={openHoliday}>
            <HolidaySlideArt />
            <span className="promo-nq"><NimiqHex />{t('promo_badge')}</span>
            <span className="promo-txt promo-hol-txt">
              <b>{holLine1}<br />{holLine2}</b>
              <small>{t('hol_slide_sub')}</small>
            </span>
          </button>
        )}
        {slides.map((b, i) => (
          <button type="button" key={b.key} className="promo-slide" aria-haspopup="dialog" onClick={() => onOpen?.(b.key)}>
            <img className="promo-photo" src={fullPhoto(b.key)} alt="" loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
            <span className="promo-shade" aria-hidden="true" />
            <span className="promo-nq"><NimiqHex />{t('promo_badge')}</span>
            <span className="promo-txt">
              <b>{t(`promo_${b.key}`)}</b>
              <small>{t('cat_cta', { brand: b.name })} ›</small>
            </span>
          </button>
        ))}
      </div>
      <span className="cdots promo-dots" aria-hidden="true">
        {holiday && <i key="__holiday" className={cur === 0 ? 'on' : undefined} />}
        {slides.map((b, k) => { const idx = holiday ? k + 1 : k; return <i key={b.key} className={idx === cur ? 'on' : undefined} /> })}
      </span>
    </section>
  )
}
