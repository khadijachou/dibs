import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Mascot, Wordmark } from '../components/ui.jsx'
import { getName } from '../lib/name.js'
import { version } from '../../package.json'

// VF screen 01 (Dibs 2.0): the coral splash shown while start() connects (and at least 900 ms on launch).
// The whole screen is coral in both themes: a glowing squirrel (part 1 Mascot), the cream wordmark, one cream
// line (the tagline, or "Welcome back, {name}" for a returning user), three bouncing cream dots, and the footer.
// The connecting status stays readable for screen readers; when the network is slow a Try again button appears.
// When `done` turns true the coral background blends into the theme ground, everything fades, then onGone() lets
// App show the next screen. Reduced motion: a static squirrel and dots, a small "Loading" line, and no exit fade.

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

const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }

// Version in the footer: trim a trailing ".0" so "2.0.0" shows as "v2.0".
const verText = version.endsWith('.0') ? version.slice(0, -2) : version

export default function Splash({ done = false, onGone }) {
  const { t } = useApp()
  const root = useRef(null)
  const [slow, setSlow] = useState(false)

  const greet = useMemo(() => {
    let onboarded = false
    try { onboarded = localStorage.getItem('dibs.onboarded') === '1' } catch { /* private mode */ }
    return greetingKey({ onboarded, name: getName() })
  }, [])

  // Slow connection: after 8 s with no result, show the connecting line and a Try again button.
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(id)
  }, [])

  // Exit: the coral background blends into the theme ground, the splash fades, then onGone(). Reduced motion leaves at once.
  useEffect(() => {
    if (!done) return
    if (reducedMotion()) { onGone?.(); return }
    root.current?.classList.add('out')
    const gone = setTimeout(() => onGone?.(), EXIT_MS)
    return () => clearTimeout(gone)
  }, [done])

  const showSlow = slow && !done

  return (
    <div className="app splash" ref={root}>
      <p className="sr-only" role="status">{showSlow ? t('err_ENV_NO_CONSENSUS_title') : t('loading')}</p>
      <div className="splash-mid">
        <div className="splash-squirrel" aria-hidden="true">
          <span className="splash-glow" />
          <Mascot className="splash-mascot" />
          <span className="splash-shadow" />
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
