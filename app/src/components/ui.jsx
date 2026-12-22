import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../App.jsx'
import { fmtNim } from '../lib/format.js'
import { useCountUp } from '../lib/useCountUp.js'
import { brandIcon, DARK_TILES } from '../lib/brandIcons.js'
import { useFullscreen } from '../lib/fullscreen.js'
import { fmtFiatValue, pickFiat, chooseFiat } from '../lib/fiatValue.js'
import { getLastRates } from '../lib/price.js'
import { CURRENCY_EVENT, effectiveCurrency, getCurrency } from '../lib/currency.js'
import { host } from '../lib/nimiq.js'
import { useUnreadNews } from '../lib/newsSeen.js'
import { getTheme, THEME_EVENT } from '../lib/theme.js'
import { MASCOT, MASCOT_HAT, WORDMARK } from './logoArt.js'
import { StatItem } from './chunky.jsx'
import { listGoals } from '../lib/goals.js'
import { insights } from '../lib/insights.js'
import FullscreenSheet from './FullscreenSheet.jsx'

const PATHS = {
  back: <path d="M15 5l-7 7 7 7" />,
  chevron: <path d="M9 5l7 7-7 7" />,
  game: <><rect x="2" y="7" width="20" height="11" rx="5" /><path d="M7 11v3M5.5 12.5h3M15 12h.01M18 12h.01" /></>,
  signal: <path d="M5 19v-3M10 19v-7M15 19V9M20 19V5" />,
  music: <><path d="M9 18V6l11-2v12" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></>,
  bag: <><path d="M5 8h14l-1 12H6z" /><path d="M9 8a3 3 0 0 1 6 0" /></>,
  phone: <><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>,
  play: <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M10 9.5v5l4.5-2.5z" /></>,
  shield: <><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></>,
  gift: <><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18" /><path d="M12 8c-2-4-6-4-6-1.5S10 8 12 8zM12 8c2-4 6-4 6-1.5S14 8 12 8z" /></>,
  food: <><path d="M6 3v8a2 2 0 0 0 4 0V3M8 11v10" /><path d="M16 21V3c2 1 3 4 3 7h-3" /></>,
  travel: <><path d="M3 15l7-2 4-9 2 1-2 8 6-1 1 2-7 3-4 4H7l2-4-6 1z" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  expand: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />, // four corners (full screen)
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.6-3.6" /></>,
  tabGoals: <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />, // house (Home tab)
  tabStake: <><ellipse cx="12" cy="6.5" rx="7" ry="3" /><path d="M5 6.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" /><path d="M5 11.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" /></>,
  tabHistory: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  tabProfile: <><circle cx="12" cy="8.5" r="3.8" /><path d="M4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6" /></>,
  tabMore: <><circle cx="5.5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18.5" cy="12" r="1.2" /></>,
  bell: <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>, // More > What's new, unread
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.6v.01" /></>, // an "i" in a circle (info lines)
  speaker: <><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></>, // Preferences > Sound, test sound
  swap: <><path d="M7 4 4 7l3 3M4 7h13" /><path d="M17 14l3 3-3 3M20 17H7" /></>, // two arrows (History, card changed)
  bulb: <><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2.2h5a3 3 0 0 1 1.1-2.2A6 6 0 0 0 12 3z" /><path d="M9.5 19h5M10.5 21.5h3" /></>, // a light bulb ("Did you know?")
  wallet: <><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M16 11.5h5v4h-5a2 2 0 0 1 0-4z" /></>, // a wallet (Savings: NIM back in your wallet)
  chart: <><path d="M4 20h16" /><path d="M7 16.5v-4M12 16.5V6.5M17 16.5V10" /></>, // bars (Insights, big-update sheet)
  share: <><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="M8.3 10.8 15.7 6.2M8.3 13.2l7.4 4.6" /></>, // share nodes (big-update sheet)
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" /></>, // sun (More: switch to light)
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />, // crescent moon (More: switch to dark)
  close: <path d="M6 6l12 12M18 6 6 18" />, // an × (close a toast)
  heart: <path d="M12 20s-7-4.6-9.3-9A5 5 0 0 1 12 6a5 5 0 0 1 9.3 5c-2.3 4.4-9.3 9-9.3 9z" />, // wishlist heart (outline)
  heartFilled: <path d="M12 20s-7-4.6-9.3-9A5 5 0 0 1 12 6a5 5 0 0 1 9.3 5c-2.3 4.4-9.3 9-9.3 9z" fill="currentColor" stroke="none" />, // hearted
  users: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19c.7-3 3-4.6 5.5-4.6s4.8 1.6 5.5 4.6" /><path d="M16 5.6a3.2 3.2 0 0 1 0 6M17.8 19c-.3-1.6-1-2.9-2-3.8" /></>, // Friends (two people)
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>, // who sees what
  sparkle: <><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" /></>, // My look (a sparkle)
  // v1.11 Weekly plan card facts (components/WeeklyPlan.jsx): calendar, coins, flag.
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 9.5h17M8 3.5v3M16 3.5v3" /></>,
  coins: <><ellipse cx="8.5" cy="7.5" rx="5.5" ry="3" /><path d="M3 7.5v4c0 1.66 2.46 3 5.5 3" /><path d="M10 8.7c2.6.4 4.5 1.6 4.5 3.3 0 1.66-2.46 3-5.5 3M14.5 12v4c0 1.66-2.46 3-5.5 3-1.14 0-2.2-.19-3-.5" /></>,
  flag: <path d="M6 21V4M6 4.5h11l-2.5 4 2.5 4H6" />,
  // Dibs 2.0 part 21: the Card sheet Region tile (and the "My region isn't here" GlobeIcon, which reuses this).
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z" /></>,
}

// Bottom tab bar on the four top-level screens (App.jsx decides where it shows).
const TABS = [
  { route: 'home', icon: 'tabGoals', label: 'tab_goals' },
  { route: 'stake', icon: 'tabStake', label: 'tab_stake' },
  { route: 'history', icon: 'tabHistory', label: 'tab_history' },
  { route: 'profile', icon: 'tabProfile', label: 'tab_profile' },
  { route: 'more', icon: 'tabMore', label: 'tab_more' },
]
export const TAB_ROUTES = TABS.map((x) => x.route)

// The five tab glyphs, each a filled 32 px drawing (home-v2-reference.jsx TI), keyed by route (savings = Stake).
// Coloured like the app icon, so the same in both themes. Decorative: the button carries the accessible name.
const TAB_ICONS = {
  home: <svg viewBox="0 0 32 32"><path d="M4 15.5 16 5l12 10.5V27a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="#E8482A" /><path d="M4 15.5 16 5l12 10.5" fill="none" stroke="#B02A10" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /><rect x="12.5" y="18" width="7" height="11" rx="2" fill="#FFF6EC" /></svg>,
  stake: <svg viewBox="0 0 32 32"><ellipse cx="16" cy="24" rx="10" ry="4" fill="#C99A1E" /><rect x="6" y="18" width="20" height="6" fill="#C99A1E" /><ellipse cx="16" cy="18" rx="10" ry="4" fill="#FFC94D" /><ellipse cx="16" cy="15" rx="10" ry="4" fill="#C99A1E" /><rect x="6" y="9" width="20" height="6" fill="#C99A1E" /><ellipse cx="16" cy="9" rx="10" ry="4" fill="#FFD976" /><ellipse cx="16" cy="9" rx="5" ry="1.8" fill="#C99A1E" opacity=".45" /></svg>,
  history: <svg viewBox="0 0 32 32"><circle cx="16" cy="16.5" r="12" fill="#15896A" /><circle cx="16" cy="16.5" r="8.5" fill="#E2F3EC" /><path d="M16 11v6l4 2.5" fill="none" stroke="#15896A" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  profile: <svg viewBox="0 0 32 32"><circle cx="16" cy="11.5" r="6.5" fill="#FF7A5C" /><path d="M4.5 28c1-6.5 5.6-10 11.5-10s10.5 3.5 11.5 10z" fill="#FF7A5C" /><path d="M8 27.5c1.3-4.3 4.4-6.4 8-6.4" fill="none" stroke="#FFF1EA" strokeWidth="2" strokeLinecap="round" opacity=".7" /></svg>,
  more: <svg viewBox="0 0 32 32"><rect x="3" y="6" width="26" height="20" rx="7" fill="#8E86A0" /><circle cx="10" cy="16" r="2.6" fill="#FFF6EC" /><circle cx="16" cy="16" r="2.6" fill="#FFF6EC" /><circle cx="22" cy="16" r="2.6" fill="#FFF6EC" /></svg>,
}

export function TabBar({ current }) {
  const { t, reset } = useApp()
  const unread = useUnreadNews() // important news not opened yet: a coral dot on the More icon
  return (
    <nav className="tabbar" aria-label={t('tabs_label')}>
      {TABS.map((x) => (
        <button type="button" key={x.route} className={`tab${x.route === current ? ' on' : ''}`} aria-label={t(x.label)} aria-current={x.route === current ? 'page' : undefined}
          onClick={() => { if (x.route !== current) { reset(x.route); window.scrollTo(0, 0) } }}>
          <span className="tab-ico" aria-hidden="true">{TAB_ICONS[x.route]}</span>
          {x.route === 'more' && unread && <i className="news-dot" aria-hidden="true" />}
          <span className="sr-only">{t(x.label)}</span>
          {x.route === 'more' && unread && <span className="sr-only">{t('news_new')}</span>}
        </button>
      ))}
    </nav>
  )
}

export function Icon({ name, size = 22, stroke = 2 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  )
}

// Dibs mark: a lowercase d whose stem ends in a bookmark ribbon (brand kit v1).
// Drop in the official dibs-mark SVG from the brand kit when it is in the repo.
export function Logo({ size = 28, color = 'var(--gold)' }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32">
      <circle cx="13" cy="20" r="8" fill="none" stroke={color} strokeWidth="5" />
      <path d="M24 2v22l-3.5-3-3.5 3V2z" fill={color} />
    </svg>
  )
}

// The Dibs mark exactly as in the app icon (public/favicon.svg, the 1024 vector master): a lowercase d whose
// stem ends in a bookmark notch. Vector, so it is sharp at any density. Box: 192 x 246.
// As strings too: the badge medal (components/Badge.jsx) and the share poster draw the same mark from SVG markup.
export const MARK_RING = 'M0 153.5a96 96 0 1 0 192 0a96 96 0 1 0-192 0ZM57.5 153a38.5 38.5 0 1 0 77 0a38.5 38.5 0 1 0-77 0Z'
export const MARK_RIBBON = '135,0 163.5,28.5 192,0 192,246 135,246'
const MARK = (
  <>
    <path fillRule="evenodd" d={MARK_RING} />
    <polygon points={MARK_RIBBON} />
  </>
)
export const CREAM = '#FFF6EC'
export const INK = '#23212B'
export const CORAL = '#E8482A' // the brand coral, same value as --gold in styles.css

// The single "d" (brand mark): the same drawing and box as public/dibs-logo/dibs-mark-*.svg. The box is a little
// taller than the stem (ring centre 153.5, radius 96, so the ring ends at 249.5): the ring is never cut.
// Drawn inline, not loaded as a file, so the splash shows it on the first frame and its colour can be set.
export function DibsMark({ className = '', color = CORAL }) {
  return <svg className={className} aria-hidden="true" viewBox="-0.5 -0.5 193 250.5" fill={color}>{MARK}</svg>
}

// The v1 "ibs" outline is kept exported: the badge medal (components/Badge.jsx) and other v1 callers still use it.
export const IBS = 'M117 16.43Q117 9.64 121.84 5.14Q126.68 0.64 134.32 0.64Q141.79 0.64 146.63 5.14Q151.47 9.64 151.47 16.43Q151.47 23.05 146.63 27.55Q141.79 32.05 134.32 32.05Q126.68 32.05 121.84 27.55Q117 23.05 117 16.43ZM148.75 41.9V136.64H119.72V41.9ZM226 40.54Q237.72 40.54 247.23 46.49Q256.73 52.43 262.25 63.46Q267.77 74.5 267.77 89.1Q267.77 103.7 262.25 114.82Q256.73 125.95 247.23 131.97Q237.72 138 226 138Q215.99 138 208.51 134.01Q201.04 130.02 196.8 123.4V136.64H167.77V11H196.8V55.31Q200.87 48.69 208.51 44.62Q216.16 40.54 226 40.54ZM217.34 65.84Q208.68 65.84 202.66 72.12Q196.63 78.41 196.63 89.27Q196.63 100.14 202.66 106.42Q208.68 112.7 217.34 112.7Q226 112.7 232.11 106.33Q238.23 99.97 238.23 89.1Q238.23 78.24 232.2 72.04Q226.17 65.84 217.34 65.84ZM275.92 105.57H304.61Q305.12 110.49 309.2 113.55Q313.27 116.61 319.22 116.61Q324.65 116.61 327.62 114.48Q330.59 112.36 330.59 108.97Q330.59 104.89 326.35 102.94Q322.1 100.99 312.59 98.61Q302.41 96.23 295.61 93.6Q288.82 90.97 283.9 85.28Q278.98 79.59 278.98 69.92Q278.98 61.77 283.48 55.06Q287.97 48.35 296.72 44.45Q305.46 40.54 317.52 40.54Q335.34 40.54 345.62 49.37Q355.89 58.2 357.42 72.8H330.59Q329.91 67.88 326.26 64.99Q322.61 62.11 316.67 62.11Q311.57 62.11 308.86 64.06Q306.14 66.01 306.14 69.41Q306.14 73.48 310.47 75.52Q314.8 77.56 323.97 79.59Q334.5 82.31 341.12 84.94Q347.74 87.57 352.75 93.43Q357.76 99.29 357.93 109.14Q357.93 117.46 353.26 123.99Q348.59 130.53 339.84 134.26Q331.1 138 319.55 138Q307.16 138 297.48 133.76Q287.8 129.51 282.2 122.13Q276.6 114.74 275.92 105.57Z'

// The v3 squirrel mascot: the traced art (potrace groups with a transform) from public/dibs-logo-v3/mascot.svg,
// as data in logoArt.js (each path byte for byte). Drawn inline so it is sharp at any density and on the first frame.
// Size it with CSS height only (.lockup-m 44 px, .splash-mascot 120 px). Decorative, so aria-hidden.
export function Mascot({ className = '' }) {
  return (
    <svg className={className} aria-hidden="true" viewBox={MASCOT.viewBox}>
      {MASCOT.groups.map((g, i) => <path key={i} transform={g.transform} fill={g.fill} d={g.d} />)}
    </svg>
  )
}

// The holiday squirrel (Dib wearing a hat), traced art from public/dibs-logo-v3/mascot-hat.svg as data in logoArt.js
// (MASCOT_HAT, each path byte for byte). Only the December splash uses it; drawn inline like Mascot, sized by CSS.
export function MascotHat({ className = '' }) {
  return (
    <svg className={className} aria-hidden="true" viewBox={MASCOT_HAT.viewBox}>
      {MASCOT_HAT.groups.map((g, i) => <path key={i} transform={g.transform} fill={g.fill} d={g.d} />)}
    </svg>
  )
}

// "dibs" wordmark v3: the traced art from public/dibs-logo-v3/wordmark-on-light.svg, as data in logoArt.js (each path
// byte for byte, viewBox 164 2226 2357 953). The 'd' group is always coral; the 'ibs' group is cream when cream, ink
// otherwise. A color prop paints the whole wordmark one colour. Size it with CSS height only (.wordmark 25-34 px).
export function Wordmark({ cream = true, color, className = '' }) {
  const ibs = color || (cream ? CREAM : INK)
  return (
    <svg className={`wordmark ${className}`} role="img" aria-label="Dibs" viewBox={WORDMARK.viewBox}>
      {WORDMARK.groups.map((g, i) => (
        <path key={i} transform={g.transform} fill={color || (g.role === 'ibs' ? ibs : CORAL)} d={g.d} />
      ))}
    </svg>
  )
}

// Dibs 2.0 part 6a: the header shows the v3 wordmark only (Dib the mascot is gone from the header, app-wide; it still
// appears on the splash, onboarding, the Home line, moments, the empty Home and the Profile quests). The side-by-side
// lockup (mascot + wordmark) is retired. cream flows to the wordmark (header on ink).

// The brand logo tile, the one component for every brand logo in the app (catalogue, goal cards, Plan, timer ring,
// flip face, Stake, sheets, splash, onboarding). Always the same box: a div.blogo tile that clips its content
// (overflow hidden), with one glyph inside (.blogo-glyph):
//   si:     the brand's simple-icons glyph, inline SVG in its official colour, contained at 64 % on a white plate
//           (si dark: brands whose colour is black, drawn like their app icon, lib/brandIcons.js DARK_TILES)
//   img:    the brand PNG (Amazon only), contained with padding on a white plate
//   letter: the brand's letter in white on the brand colour
// Containers only set the tile's size and radius (.ut-logo .blogo { width: 68px }); the glyph rules are specific
// enough that a container rule such as `.ut-ring svg { position: absolute; width: 100% }` can never reach it.
export function BrandLogo({ brand, className = '' }) {
  const icon = brandIcon(brand?.key)
  // nudge (lib/brands.js): a tiny optical shift of the glyph inside the plate, in % of the glyph, same for a glyph or a
  // picture. translate % is of the element itself, so it scales with the tile and one value fixes every screen at once.
  const n = brand?.nudge
  const nudge = n ? { transform: `translate(${n.x || 0}%, ${n.y || 0}%)` } : undefined
  if (icon) {
    const dark = DARK_TILES[brand.key] // black-logo brands drawn like their app icons (Steam: white on #171A21)
    return (
      <div className={`blogo si${dark ? ' dark' : ''} ${className}`} style={dark ? { background: dark.bg } : undefined} aria-hidden="true">
        <svg className="blogo-glyph" viewBox="0 0 24 24" fill={dark ? dark.fg : `#${icon.hex}`} style={nudge}><path d={icon.path} /></svg>
      </div>
    )
  }
  if (brand?.logo) {
    const plate = brand.logoPlate
    // logoFit 'wide' draws a wide wordmark at the full plate width (styles.css) instead of the 84 % contain box.
    const wide = brand.logoFit === 'wide'
    return (
      <div className={`blogo img${plate === 'fill' ? ' fill' : ''} ${className}`} style={plate && plate !== 'fill' ? { background: plate } : undefined} aria-hidden="true">
        <img className={`blogo-glyph${wide ? ' wide' : ''}`} src={brand.logo} alt="" style={nudge} />
      </div>
    )
  }
  return (
    <div className={`blogo letter ${className}`} style={brand?.tile ? { background: brand.tile.bg, color: brand.tile.fg } : undefined} aria-hidden="true">
      <span className="blogo-glyph">{brand?.tile?.letter || (brand?.name || '?')[0]}</span>
    </div>
  )
}

const LANGS = ['en', 'fr', 'es']

// "EN · FR · ES" segmented control (onboarding, Preferences, and inside the More language chip).
export function LangSwitch({ onPick }) {
  const { t, lang, setLang } = useApp()
  return (
    <div className="lang-seg" role="group" aria-label={t('lang_label')}>
      {LANGS.map((l) => (
        <button type="button" key={l} lang={l} aria-pressed={l === lang} className={l === lang ? 'on' : ''}
          onClick={() => { setLang(l); onPick?.(l) }}>{l.toUpperCase()}</button>
      ))}
    </div>
  )
}

// Does " · value" fit in the header? Judged on the final value (a hidden copy in .bal-m), never per
// count-up frame: the room the header's items need without the shown value, plus the final value,
// against the header's width. Re-checked on resize, on a new value and once the fonts are in.
function useValueFits(headerRef, finalValue, deps) {
  const [fits, setFits] = useState(false)
  useLayoutEffect(() => {
    const h = headerRef.current
    if (!h || !finalValue) { setFits(false); return }
    const check = () => {
      const m = h.querySelector('.bal-m'); if (!m) return
      const cs = getComputedStyle(h)
      const items = [...h.children].filter((c) => !['absolute', 'fixed'].includes(getComputedStyle(c).position))
      let need = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + (parseFloat(cs.columnGap) || 0) * (items.length - 1)
      for (const c of items) need += c.classList.contains('grow') ? (c.firstElementChild?.getBoundingClientRect().width || 0) : c.getBoundingClientRect().width
      need -= h.querySelector('.bal-v')?.getBoundingClientRect().width || 0
      need += m.getBoundingClientRect().width
      setFits(need <= h.clientWidth + 0.5)
    }
    check()
    const ro = new ResizeObserver(check)
    ro.observe(h)
    const m = h.querySelector('.bal-m'); if (m) ro.observe(m)
    document.fonts?.ready.then(check).catch(() => {})
    return () => ro.disconnect()
  }, [finalValue, ...deps]) // eslint-disable-line react-hooks/exhaustive-deps
  return fits
}

// The Currency choice (More > Preferences > Currency, lib/currency.js); re-renders on every change, without a reload.
const onCurrency = (cb) => { window.addEventListener(CURRENCY_EVENT, cb); return () => window.removeEventListener(CURRENCY_EVENT, cb) }
export const useCurrencyChoice = () => useSyncExternalStore(onCurrency, getCurrency)

// The rate for NIM values in the Currency choice (in Auto the Nimiq Pay currency): only with a live rate; a missing
// rate falls back to USD, then to null (lib/fiatValue.js pickFiat). One path for the header pill and Savings.
export function useFiat() {
  const { prices, refreshing, snap } = useApp()
  useCurrencyChoice()
  const code = effectiveCurrency(host.fiat()) || 'USD'
  const live = prices?.live ? pickFiat(prices.rates, code) : null
  // Newest wins (lib/fiatValue.js chooseFiat): a live rate; else, while Home still refreshes behind the splash, the
  // instant-Home snapshot rate; else the last saved rate kept on the phone (2.1.3), marked stale, so the $ line still
  // shows and Home never stays faded waiting on the rate. The real rate replaces it the moment prices land.
  const snapRate = Number.isFinite(snap?.fiatRate) ? { code, rate: snap.fiatRate } : null
  const lastSaved = getLastRates()
  const last = lastSaved ? pickFiat(lastSaved.rates, code) : null
  return chooseFiat({ live, snap: snapRate, refreshing, last })
}

// The look in effect ('dark' or 'light'), live: re-renders on any theme change (a tap, the Appearance row, or a live
// Auto change of the phone's setting).
const onTheme = (cb) => { window.addEventListener(THEME_EVENT, cb); return () => window.removeEventListener(THEME_EVENT, cb) }
export const useThemeLook = () => useSyncExternalStore(onTheme, getTheme, () => 'dark')

export function Header({ onBack, onInk = false }) {
  const { t, balance, demo, lang, reset, isBlocked, go, address, refreshing, snap } = useApp()
  // The balance pill opens Savings from any screen that shows it; on Savings itself it does nothing visible.
  // While a Nimiq Pay request is open (a deposit, an unlock step, a payment) back is blocked, so the pill is too:
  // leaving the waiting screen would strand the deposit (the goal never records it, dibs:pending stays).
  const openSavings = () => {
    if (isBlocked?.()) return
    let name = null
    try { name = window.history.state?.route?.name } catch { /* no history state */ }
    if (name !== 'stake') { reset('stake'); window.scrollTo(0, 0) }
  }
  // Weeks saved out of the last 8 (lib/insights.js), read from the ledger. Taps to Insights, the same destination
  // as the Savings and recap links; blocked while a Nimiq Pay request is open, like the balance. The weeks item is
  // hidden until the first deposit ever (hasAny): a brand-new user never sees a bare "0". Applies on every screen.
  const ins = insights(listGoals(address), Date.now())
  const weeksSaved = ins.weeksSaved
  const everDeposited = ins.hasAny
  const openInsights = () => { if (isBlocked?.()) return; go('insights') }
  // Instant Home (13b): until the real balance lands, show the snapshot balance faded, with a small coral spinner; the
  // count-up then runs from the snapshot to the fresh figure. baseBal is the number on screen (real, else snapshot).
  const baseBal = balance != null ? balance : (refreshing ? (Number.isFinite(snap?.balance) ? snap.balance : null) : null)
  const balLoading = refreshing && balance == null && baseBal != null
  const balanceShown = useCountUp(baseBal)
  const fs = useFullscreen()
  const [fsAsk, setFsAsk] = useState(false)
  const headerRef = useRef(null)
  // The balance's value in the Currency choice, in Auto the Nimiq Pay currency (lib/price.js rates): only with a live
  // rate; a missing rate falls back to USD, then to nothing (lib/fiatValue.js pickFiat).
  const choice = useCurrencyChoice()
  const fiat = useFiat()
  const finalValue = baseBal == null ? null : fmtFiatValue(baseBal, fiat, lang)
  const fits = useValueFits(headerRef, finalValue, [lang, choice, demo, onBack ? 1 : 0, fs.supported && !fs.on])
  const valueShown = finalValue && fits ? fmtFiatValue(Math.round(balanceShown), fiat, lang) : null
  return (
    <header ref={headerRef} className={`header${onInk ? ' on-ink' : ''}`}>
      {onBack ? (
        <button type="button" className="icon-btn" aria-label={t('back')} onClick={onBack}><Icon name="back" stroke={2.2} /></button>
      ) : (
        <div style={{ width: 8 }} aria-hidden="true" />
      )}
      <div className="grow">
        <button type="button" className="home-link" aria-label="Dibs" onClick={() => reset('home')}><Wordmark cream className="header-wm" /></button>
      </div>
      {demo && <span className="badge-demo">{t('demo')}</span>}
      <div className="hstats">
        {everDeposited && (
          <StatItem className="hstat-weeks" onClick={openInsights} aria-label={t('recap_weeks', { n: weeksSaved })}
            tile={<span className="chunk-tile-mint"><Icon name="calendar" size={17} stroke={2.6} /></span>} value={weeksSaved} />
        )}
        {baseBal == null
          ? <StatItem className="hstat-bal" aria-label={t('goal_reading')}
              tile={<span className="chunk-coin" />} value={<span className="bal-sk">000,000 NIM</span>} />
          : (
            <StatItem className={`hstat-bal${balLoading ? ' bal-loading' : ''}`} onClick={balLoading ? undefined : openSavings} aria-label={t('balance_open')}
              tile={<span className="chunk-coin" />}
              value={<>
                <span className="bal-num">
                  {fmtNim(Math.round(balanceShown), lang)} NIM
                  {valueShown && <span className="bal-v">{' · '}{valueShown}</span>}
                </span>
                {balLoading && <span className="bal-spin" aria-hidden="true" />}
                {finalValue && <span className="bal-m" aria-hidden="true">{' · '}{finalValue}</span>}
              </>} />
          )}
      </div>
      {/* Only inside Nimiq Pay, and hidden in full screen: Nimiq Pay shows its own exit button there. */}
      {fs.supported && !fs.on && (
        <button type="button" className="icon-btn fs-btn" aria-label={t('fs_btn')} onClick={() => setFsAsk(true)}><Icon name="expand" size={20} /></button>
      )}
      {fsAsk && <FullscreenSheet onClose={() => setFsAsk(false)} />}
    </header>
  )
}

// One dot per week from the start to the deadline. done = weeks covered, now = current week index.
// One dot per week, sized to always fit the card (CSS var --n). Above BAR_WEEKS weeks a continuous bar instead.
// Done dots use the class "done", never "ok": .ok is the global mint notice band and its padding inflated them.
const BAR_WEEKS = 20
export function WeekDots({ total, done = 0, now = -1, left, right, planMode = false }) {
  const n = Math.max(1, total)
  const lab = (left || right) && <div className="lab"><span>{left}</span>{right && <span>{right}</span>}</div>
  if (n > BAR_WEEKS) {
    const pct = planMode ? 0 : Math.min(100, (done / n) * 100)
    const nowPct = planMode || now < 0 ? null : Math.min(100, ((now + 0.5) / n) * 100)
    return (
      <div className="weeks">
        <div className="wbar" role="img" aria-label={left || undefined}>
          <i className="fill" style={{ width: `${pct}%` }} />
          {nowPct != null && now >= done && <i className="mark" style={{ left: `${nowPct}%` }} />}
          <i className={`end${pct >= 100 ? ' done' : ''}`} />
        </div>
        {lab}
      </div>
    )
  }
  const dots = []
  for (let i = 0; i < n; i++) {
    const ok = !planMode && i < done
    let cls = 'd'
    if (planMode && i === 0) cls += ' first'
    else if (ok) cls += ' done'
    else if (!planMode && i === now) cls += ' now'
    if (i === n - 1) cls += ' last'
    dots.push(<div key={'d' + i} className={cls} />)
    if (i < n - 1) dots.push(<div key={'l' + i} className={`ln${!planMode && i + 1 < done ? ' done' : ''}`} />)
  }
  return (
    <div className="weeks">
      <div className="dots" style={{ '--n': n }}>{dots}</div>
      {lab}
    </div>
  )
}

export function Ring({ value, size = 120, stroke = 12, track = '#e6dccf', color = '#E8482A', label }) {
  const r = 52
  const c = 2 * Math.PI * r
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox="0 0 120 120">
      <circle cx="60" cy="60" r={r} fill="none" stroke={track} strokeWidth={stroke} />
      <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={c.toFixed(1)} strokeDashoffset={(c * (1 - Math.min(1, value))).toFixed(1)}
        transform="rotate(-90 60 60)" style={{ transition: 'stroke-dashoffset 600ms ease' }} />
    </svg>
  )
}

export function ErrorBox({ error }) {
  const { t } = useApp()
  if (!error) return null
  return <div className="err" role="alert">{t('error', { msg: error.message || String(error) })}</div>
}

// One message component for every problem (error plan): what happened, is my NIM safe, what to do.
// tone: info | wait | stop | ok
// children: extra lines under the sub (Pay: the price-changed rows).
export function Notice({ tone = 'info', title, sub, safe, safeTone = 'g', actions = [], children = null }) {
  const icon = { info: 'i', wait: '', stop: '!', ok: '✓' }[tone]
  return (
    <div className={`notice n-${tone}`} role={tone === 'stop' ? 'alert' : 'status'}>
      <div className="ic" aria-hidden="true">{icon}</div>
      <div>
        <div className="nt">{title}</div>
        {sub && <div className="ns">{sub}</div>}
        {children}
        {safe && <div className={`safe ${safeTone}`}>{safeTone === 'g' ? '● ' : ''}{safe}</div>}
        {actions.length > 0 && (
          <div className="nacts">
            {actions.map((a, i) => <button type="button" key={a.label} className={`nbtn${i === 0 ? ' pri' : ''}`} onClick={a.onClick}>{a.label}</button>)}
          </div>
        )}
      </div>
    </div>
  )
}

export function FieldError({ children }) {
  return <p className="ferr" role="alert">{children}</p>
}

// Bottom sheet: dimmed backdrop, panel from the bottom. Tap outside or Escape closes it.
// label: the dialog's accessible name when the sheet draws its own heading (no title).
export function Sheet({ title, label, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label || title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" aria-hidden="true" />
        {title && <h3 className="sheet-title">{title}</h3>}
        {children}
      </div>
    </div>,
    document.body,
  )
}

// "Dibs!" stamp (M4). Decorative: fixed overlay, no pointer events, hidden from screen readers.
// Portalled to <body> so the .screen enter transform cannot become its containing block. Unmounts after 2 s.
export function Stamp() {
  const [on, setOn] = useState(true)
  useEffect(() => { const id = setTimeout(() => setOn(false), 2000); return () => clearTimeout(id) }, [])
  return on ? createPortal(<div className="stamp" aria-hidden="true">Dibs!</div>, document.body) : null
}
