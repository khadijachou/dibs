import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Mascot, MascotHat, Wordmark, BrandLogo, useThemeLook } from '../components/ui.jsx'
import { getName } from '../lib/name.js'
import { splashMode } from '../lib/splashTiming.js'
import { splashBrands } from '../lib/splashBrands.js'
import { version } from '../../package.json'

// VF screen 01 (Dibs 2.0): the coral splash shown while start() connects (and at least 800 ms on launch).
// The whole screen is coral in both themes: a glowing squirrel (part 1 Mascot), the cream wordmark, one cream
// line (the tagline, or "Welcome back, {name}" for a returning user), three bouncing cream dots, and the footer.
// Four small gift cards float around the squirrel (behind it, over the glow), all year. In December (11 to 31) the
// squirrel wears a hat and cream snow falls; late at night (23:00 to 05:00) the squirrel sleeps, breathing slowly,
// and the line becomes splash_night (night wins over the hat, but December nights keep the snow and the cards).
// The connecting status stays readable for screen readers; when the network is slow a Try again button appears.
// When `done` turns true the coral background blends into the theme ground, everything fades, then onGone() lets
// App show the next screen. Reduced motion: a static squirrel, static cards, no snow, a small "Loading" line.

// The greeting line: returning = onboarded with a saved name (the one Home uses), else the tagline. Pure, so it is
// tested on its own (onboarded+name, onboarded without name, not onboarded). No server call, no t() inside.
export function greetingKey({ onboarded, name }) {
  const n = (name || '').trim()
  if (onboarded && n) return { key: 'splash_back', params: { name: n } }
  return { key: 'splash_tag', params: null }
}

// The official Nimiq logo, path copied unchanged from @nimiq/style 0.8.5 (src/icons/hexagon.svg). Never redraw it.
const NimiqHex = () => (
  <svg className="splash-nq" viewBox="0 0 27 24" width="14" height="14" aria-hidden="true">
    <path fill="currentColor" d="M26.6991 10.875L21.0741 1.125C20.6691 0.4275 19.9266 0 19.1241 0H7.87414C7.07164 0 6.32914 0.4275 5.92789 1.125L0.302891 10.875C-0.0983594 11.5725 -0.0983594 12.4275 0.302891 13.125L5.92789 22.875C6.32914 23.5725 7.07164 24 7.87414 24H19.1241C19.9266 24 20.6691 23.5725 21.0704 22.875L26.6954 13.125C27.1004 12.4275 27.1004 11.5725 26.6991 10.875Z" />
  </svg>
)

const EXIT_MS = 300
const SLOW_MS = 8000

// The four floating cards, in px from the splash centre: offset, tilt and the bob delay (seconds).
const CARD_POS = [
  { x: -124, y: 6, r: -14, delay: 0 },
  { x: 128, y: -6, r: 12, delay: -1.2 },
  { x: -128, y: 150, r: 10, delay: -2.4 },
  { x: 140, y: 140, r: -10, delay: -0.6 },
]
// Night layout (v2.1.8): the night greeting is a long two-line sentence, so the two bottom cards are lifted up and out to
// flank the sleeping Dib instead of sitting under the wordmark and over the greeting. The top two keep their places; only
// the bottom two move, so no card overlaps the text or the wordmark (checked at 320, 375 and 390 px in en, fr and es).
const CARD_POS_NIGHT = [
  { x: -124, y: 6, r: -14, delay: 0 },
  { x: 128, y: -6, r: 12, delay: -1.2 },
  { x: -140, y: 84, r: 10, delay: -2.4 },
  { x: 150, y: 76, r: -10, delay: -0.6 },
]

const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }

// Version in the footer: trim a trailing ".0" so "2.0.0" shows as "v2.0".
const verText = version.endsWith('.0') ? version.slice(0, -2) : version

// A small deterministic hash -> [0, 1), so the 36 snowflakes are stable across re-renders (no jitter).
function rand01(n) {
  let s = (n >>> 0) ^ 0x9e3779b9
  s = Math.imul(s ^ (s >>> 15), 0x85ebca6b) >>> 0
  s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35) >>> 0
  s = (s ^ (s >>> 16)) >>> 0
  return s / 4294967296
}

// 36 cream flakes: a start column, a size (3 to 8 px), an opacity (0.45 to 0.9), a fall time (6 to 12 s), a start
// delay and a sideways sway (15 px, either direction). All deterministic from the index.
const FLAKES = Array.from({ length: 36 }, (_, i) => ({
  left: (rand01(i * 2 + 1) * 100).toFixed(2),
  size: (3 + rand01(i * 3 + 2) * 5).toFixed(1),
  op: (0.45 + rand01(i * 5 + 3) * 0.45).toFixed(2),
  dur: (6 + rand01(i * 7 + 4) * 6).toFixed(1),
  delay: (-rand01(i * 11 + 5) * 12).toFixed(1),
  sway: (rand01(i * 13 + 6) < 0.5 ? -15 : 15),
}))

export default function Splash({ done = false, onGone, preview = null }) {
  const { t } = useApp()
  const look = useThemeLook()
  const root = useRef(null)
  const [slow, setSlow] = useState(false)

  // Look for this launch, fixed at mount (preview overrides it in the Lab). Reduced motion likewise.
  const mode = useMemo(() => preview || splashMode(new Date()), [preview])
  const reduced = preview ? Boolean(preview.reduced) : reducedMotion()
  const cards = useMemo(() => splashBrands(), [])
  const cardPos = mode.night ? CARD_POS_NIGHT : CARD_POS
  const snow = mode.holiday && !reduced

  const greet = useMemo(() => {
    if (mode.night) return { key: 'splash_night', params: null }
    let onboarded = false
    try { onboarded = localStorage.getItem('dibs.onboarded') === '1' } catch { /* private mode */ }
    return greetingKey({ onboarded, name: getName() })
  }, [mode.night])

  // Slow connection: after 8 s with no result, show the connecting line and a Try again button. Not in a Lab preview.
  useEffect(() => {
    if (preview) return undefined
    const id = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(id)
  }, [preview])

  // Exit: the coral background blends into the theme ground, the splash fades, then onGone(). Reduced motion leaves at once.
  useEffect(() => {
    if (!done) return undefined
    if (reduced) { onGone?.(); return undefined }
    root.current?.classList.add('out')
    const gone = setTimeout(() => onGone?.(), EXIT_MS)
    return () => clearTimeout(gone)
  }, [done]) // eslint-disable-line react-hooks/exhaustive-deps

  const showSlow = slow && !done
  const cls = `app splash${mode.night ? ' is-night' : ''}${mode.holiday ? ' is-holiday' : ''}${reduced ? ' reduced' : ''}`

  return (
    <div className={cls} ref={root}>
      <p className="sr-only" role="status">{showSlow ? t('err_ENV_NO_CONSENSUS_title') : t('loading')}</p>
      <div className="splash-mid">
        <div className="splash-squirrel" aria-hidden="true">
          <span className="splash-glow" />
          {snow && (
            <div className="splash-snow">
              {FLAKES.map((f, i) => (
                <span key={i} className="splash-flake"
                  style={{ left: `${f.left}%`, width: `${f.size}px`, height: `${f.size}px`, opacity: f.op, '--dur': `${f.dur}s`, animationDelay: `${f.delay}s`, '--sway': `${f.sway}px` }} />
              ))}
            </div>
          )}
          <div className="splash-cards">
            {cards.map((b, i) => (
              <div key={b.key} className="spc" style={{ '--x': `${cardPos[i].x}px`, '--y': `${cardPos[i].y}px`, '--r': `${cardPos[i].r}deg` }}>
                <div className="spc-card" style={{ animationDelay: `${cardPos[i].delay}s` }}>
                  <BrandLogo brand={b} className="spc-logo" />
                  <span className="spc-line" />
                </div>
              </div>
            ))}
          </div>
          {mode.night
            ? <img className="splash-mascot splash-sleep" src={`/dib/sleep-${look}.svg`} alt="" aria-hidden="true" />
            : mode.holiday
              ? <MascotHat className="splash-mascot splash-hat" />
              : <Mascot className="splash-mascot" />}
          {!mode.night && <span className="splash-shadow" />}
        </div>
        <Wordmark color="#FFF6EC" className="splash-word" />
        <p className="splash-greet">{t(greet.key, greet.params)}</p>
        <div className="splash-dots" aria-hidden="true"><i /><i /><i /></div>
        <p className="splash-loading" aria-hidden="true">{t('splash_loading')}</p>
        {showSlow && (
          <div className="splash-slow">
            <p>{t('err_ENV_NO_CONSENSUS_title')}</p>
            <button type="button" className="splash-retry" onClick={() => window.location.reload()}>{t('retry')}</button>
          </div>
        )}
      </div>
      <p className="splash-line"><NimiqHex />{t('splash_line')}<span className="splash-dot" aria-hidden="true"> · </span><span className="splash-ver">v{verText}</span></p>
    </div>
  )
}
