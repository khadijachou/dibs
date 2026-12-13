// The shared onboarding frame (Dibs 2.0): the top bar (back, progress, Skip), the chunky buttons, and Dib with his
// speech bubble (the typing + the voice). Display only; nothing here touches money, the chain or the server.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Dib } from './Dib.jsx'
import { DIB_SCREENS, playVoice, preloadVoice, splitLine, stopVoice, wordTimes } from '../lib/dibVoice.js'

const reducedMotion = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }
const soundIsOff = () => { try { return localStorage.getItem('dibs.sound') === 'off' } catch { return false } }

// The sequence (seconds): Dib pops at 0, the bubble at 0.55, the voice and the first words at 0.7.
const VOICE_DELAY_MS = 700

// ---- Top bar --------------------------------------------------------------------------------------------------------
// The progress fill grows to step / total over 0.6 s. Track and fill colours come from the CSS (light/dark aware).
function Progress({ step, total }) {
  return (
    <div className="ob2-progress" role="img" aria-label={`${step} / ${total}`}>
      <i className="ob2-fill" style={{ width: `${Math.max(0, Math.min(1, step / total)) * 100}%` }} />
    </div>
  )
}

export function ObBar({ step, total = 6, onBack, onSkip }) {
  const { t } = useApp()
  return (
    <header className="ob2-bar">
      {onBack
        ? <button type="button" className="ob2-back" aria-label={t('back')} onClick={onBack}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
        : <span className="ob2-back ph" aria-hidden="true" />}
      <Progress step={step} total={total} />
      {onSkip
        ? <button type="button" className="ob-skip ob2-skip" onClick={onSkip}>{t('ob_skip')}</button>
        : <span className="ob2-skip ph" aria-hidden="true" />}
    </header>
  )
}

// ---- Buttons --------------------------------------------------------------------------------------------------------
// outline: the chunky button drawn as an outline (transparent, 2 px border, its own edge) for a second choice of equal
// weight, like "No thanks" next to "Share stats" on screen 5.
export function ObButton({ children, onClick, disabled = false, outline = false }) {
  return <button type="button" className={`ob2-btn${outline ? ' ob2-btn-outline' : ''}`} onClick={onClick} disabled={disabled}>{children}</button>
}
export function ObSecondary({ children, onClick }) {
  return <button type="button" className="ob2-secondary" onClick={onClick}>{children}</button>
}

// ---- Speaker badge --------------------------------------------------------------------------------------------------
// On the bubble's top-right corner. Toggles the app's Sound setting (dibs.sound), the same one More uses. Off silences
// Dib at once (and the tile tick); the choice stays for the whole app. Pulses when autoplay was blocked (screen 1).
function SpeakerBadge({ on, pulse, onToggle }) {
  const { t } = useApp()
  return (
    <button type="button" className={`ob2-badge${on ? '' : ' off'}${pulse ? ' pulse' : ''}`}
      aria-label={t('more_sound')} aria-pressed={on} onClick={onToggle}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9v6h3l5 4V5L7 9z" fill="currentColor" stroke="none" />
        {on
          ? <><path d="M16 9a4 4 0 0 1 0 6" /><path d="M18.5 7a7 7 0 0 1 0 10" /></>
          : <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" />}
      </svg>
    </button>
  )
}

// ---- Dib + bubble ---------------------------------------------------------------------------------------------------
// screen 1..6; the line is the i18n copy for that screen. The words fade in one by one on the voice's timing (lib/
// dibVoice.js); the voice plays through the player there (silent when Sound is off, blocked before the first tap on
// screen 1). Tapping the bubble (not the badge) replays. Reduced motion: the whole line at once, the voice still plays.
// phrase: overrides the stored timing (DIB_SCREENS[screen][lang]) so a screen whose visible line differs from the voice
// file can split its own words (screen 6 types the name into the pause the voice leaves). className: extra classes on
// the frame (screen 4 shrinks Dib and the line with the keyboard open).
export function DibBubble({ pose, size, line, screen, layout = 'big', next = null, phrase = null, className = '' }) {
  const { lang } = useApp()
  const reduced = useMemo(reducedMotion, [])
  const [count, setCount] = useState(0)        // how many words are revealed
  const [blocked, setBlocked] = useState(false) // autoplay refused (screen 1 before a tap): the badge pulses
  const [on, setOn] = useState(() => !soundIsOff())
  const [replay, setReplay] = useState(0)

  const parts = useMemo(() => {
    let wi = -1
    return splitLine(line).map((p) => ({ ...p, wi: p.space ? -1 : ++wi }))
  }, [line])
  const total = parts.filter((p) => !p.space).length

  // Type the words and play the voice; restart on a new line (also a language change) or a replay. Typing always runs
  // (Sound off only silences the voice, lib/dibVoice.js playVoice returns 'silent'); reduced motion shows it all at once.
  useEffect(() => {
    const ph = phrase || DIB_SCREENS[screen]?.[lang]
    if (next) preloadVoice(lang, next)
    setBlocked(false)
    if (reduced) {
      setCount(total)
      playVoice(lang, screen)
      return () => stopVoice()
    }
    setCount(0)
    const wt = wordTimes(line, ph)
    const timers = wt.map((w, i) => setTimeout(() => setCount(i + 1), VOICE_DELAY_MS + w.time * 1000))
    const voiceTimer = setTimeout(() => {
      playVoice(lang, screen).then((r) => { if (r === 'blocked') setBlocked(true) })
    }, VOICE_DELAY_MS)
    return () => { timers.forEach(clearTimeout); clearTimeout(voiceTimer); stopVoice() }
  }, [line, lang, screen, replay, reduced]) // eslint-disable-line react-hooks/exhaustive-deps

  // Stop Dib when the tab is hidden (he never talks to an empty room).
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') stopVoice() }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])

  const toggleSound = () => {
    const nowOff = !soundIsOff()
    try { localStorage.setItem('dibs.sound', nowOff ? 'off' : 'on') } catch { /* private mode */ }
    setBlocked(false)
    setOn(!nowOff)
    if (nowOff) stopVoice()      // turning off: silence Dib at once, leave the words where they are
    else setReplay((r) => r + 1) // turning on: play the line from the top
  }
  // Tapping the bubble (outside the badge) replays: the words retype and the voice plays again when Sound is on.
  const onBubble = () => setReplay((r) => r + 1)

  return (
    <div className={`ob2-dib ob2-dib-${layout}${reduced ? ' still' : ''}${className ? ` ${className}` : ''}`}>
      <div className="ob2-dib-art"><Dib pose={pose} size={size} /></div>
      <div className="ob2-bubble" onClick={onBubble}>
        <SpeakerBadge on={on} pulse={blocked} onToggle={(e) => { e.stopPropagation(); toggleSound() }} />
        <p className="ob2-line">
          {parts.map((p, i) => p.space
            ? <span key={i}>{p.text}</span>
            : <span key={i} className={`ob2-w${p.wi < count ? ' on' : ''}`}>{p.text}</span>)}
        </p>
      </div>
    </div>
  )
}
