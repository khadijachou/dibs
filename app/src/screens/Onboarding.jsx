import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo, Icon, Sheet, BrandLockup } from '../components/ui.jsx'
import { LegalText } from '../components/LegalText.jsx'
import { NAME_MAX, setName } from '../lib/name.js'
import { fmtPct } from '../lib/format.js'
import { ConsentStep } from '../components/StatsConsent.jsx'
import { Avatar } from '../components/Avatar.jsx'
import { consent } from '../lib/stats.js'
import { audioContext, playTick } from '../lib/sound.js'
import { BRANDS } from '../lib/brands.js'
import { ObBar, ObButton, ObSecondary, DibBubble } from '../components/ObFrame.jsx'
import { stopVoice } from '../lib/dibVoice.js'

// Cards in the step-3 picture: their BRANDS entries, so they show the same logos as the rest of the app.
const STEAM = BRANDS.find((b) => b.key === 'steam')
const NETFLIX = BRANDS.find((b) => b.key === 'netflix')
const STARBUCKS = BRANDS.find((b) => b.key === 'starbucks')
const brandGradient = (b) => ({ background: `linear-gradient(145deg, ${b.color[0]}, ${b.color[1]})` })

// Screen 2 tiles: a chip and three brand logos. A brand missing from the catalogue falls through to the next one in
// that chip; AI & Tools just takes the first three of its chip (empty preference list).
const TILES = [
  { chip: 'games', logos: ['steam', 'xbox', 'playstation'] },
  { chip: 'streaming', logos: ['netflix', 'crunchyroll', 'twitch'] },
  { chip: 'food', logos: ['ubereats', 'starbucks', 'burgerking'] },
  { chip: 'travel', logos: ['airbnb', 'hotels', 'uber'] },
  { chip: 'shopping', logos: ['amazon', 'zalando', 'handm'] },
  { chip: 'electronics', logos: ['bestbuy', 'currys', 'samsung'] },
  { chip: 'tools', logos: [] },
]
function tileLogos(chip, preferred) {
  const pool = BRANDS.filter((b) => b.chip === chip)
  const used = new Set()
  const out = []
  for (const key of preferred) {
    let b = BRANDS.find((x) => x.key === key && x.chip === chip)
    if (!b) b = pool.find((x) => !used.has(x.key))
    if (b) { used.add(b.key); out.push(b) }
  }
  for (const b of pool) { if (out.length >= 3) break; if (!used.has(b.key)) { used.add(b.key); out.push(b) } }
  return out.slice(0, 3)
}
const TILE_LOGOS = Object.fromEntries(TILES.map(({ chip, logos }) => [chip, tileLogos(chip, logos)]))

const LANG_NAME = { en: 'English', fr: 'Français', es: 'Español' }

// First run: Dib says hello (screen 1), asks what you are saving for (screen 2), then shows how it works (screen 3).
// After screen 3 the flow hands off to today's name and consent steps (part 3b will replace those). The header Skip
// and the replay from More go straight to the app. Display only: no deposit, unlock, payment or server call here.
export default function Onboarding({ onDone, replay = false }) {
  const [stage, setStage] = useState('slides') // slides -> name -> consent
  const [step, setStep] = useState(1) // 1..3
  const [dir, setDir] = useState('next') // the entering screen slides in from this side
  const [picks, setPicks] = useState(() => new Set()) // chip keys, kept for part 3b (saved there)

  const finishSlides = () => { stopVoice(); replay ? onDone() : setStage('name') }
  const leave = () => { stopVoice(); onDone() }
  const goStep = (n, d) => { setDir(d); setStep(n) }

  if (stage === 'name') return <NameStep onDone={() => (consent() === null ? setStage('consent') : onDone())} />
  if (stage === 'consent') return <ConsentStep onDone={onDone} />

  const toggle = (chip) => setPicks((prev) => {
    const next = new Set(prev)
    if (next.has(chip)) { next.delete(chip); playTick(true) } else { next.add(chip); playTick(false) }
    return next
  })

  return (
    <div className="app ob2-app">
      <ObBar step={step} total={6} onBack={step > 1 ? () => goStep(step - 1, 'back') : null} onSkip={leave} />
      <main className={`screen ob2 ob2-enter-${dir}`} key={step}>
        {step === 1 && <Hello onContinue={() => goStep(2, 'next')} />}
        {step === 2 && (
          <Pick picks={picks} onToggle={toggle}
            onContinue={() => goStep(3, 'next')} onSkipPick={() => goStep(3, 'next')} />
        )}
        {step === 3 && <How onContinue={finishSlides} />}
      </main>
    </div>
  )
}

// ---- Screen 1: hello ------------------------------------------------------------------------------------------------
function Hello({ onContinue }) {
  const { t } = useApp()
  return (
    <>
      <div className="ob2-top1"><Ob2Lang /></div>
      <DibBubble pose="wave" size={240} layout="big" screen={1} line={t('ob2_hello')} next={2} />
      <div className="bottom ob2-bottom">
        <ObButton onClick={onContinue}>{t('ob2_continue')}</ObButton>
        <p className="ob2-win"><Icon name="sparkle" size={12} /><b>{t('ob_win')}</b><span>{` · ${t('ob_win_sub')}`}</span></p>
      </div>
    </>
  )
}

// The language chooser on screen 1 only: a globe, the current language in its own name, and a chevron. No flags. Same
// setting as the app's LangSwitch, so the whole app follows. Changing it restarts Dib's line in the new language.
function Ob2Lang() {
  const { t, lang, setLang } = useApp()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  return (
    <div className="ob2-lang" ref={ref}>
      <button type="button" className="ob2-lang-btn" aria-expanded={open} aria-label={`${t('lang_label')}: ${LANG_NAME[lang]}`} onClick={() => setOpen((o) => !o)}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18" /></svg>
        <span>{LANG_NAME[lang]}</span>
        <svg aria-hidden="true" className="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="ob2-lang-pop" role="listbox">
          {['en', 'fr', 'es'].map((l) => (
            <button type="button" role="option" aria-selected={l === lang} key={l} lang={l}
              className={l === lang ? 'on' : ''} onClick={() => { setLang(l); setOpen(false) }}>
              <span>{LANG_NAME[l]}</span>
              {l === lang && <Icon name="check" size={16} stroke={2.6} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---- Screen 2: what are you saving for ------------------------------------------------------------------------------
function Pick({ picks, onToggle, onContinue, onSkipPick }) {
  const { t } = useApp()
  return (
    <>
      <DibBubble pose="plan" size={104} layout="side" screen={2} line={t('ob2_pick')} next={3} />
      <div className="ob2-tiles">
        {TILES.map(({ chip }) => {
          const on = picks.has(chip)
          return (
            <button type="button" key={chip} className={`ob2-tile${chip === 'tools' ? ' wide' : ''}${on ? ' on' : ''}`}
              aria-pressed={on} onClick={() => onToggle(chip)}>
              <span className="ob2-tile-name">{t(`chip_${chip}`)}</span>
              <span className="ob2-tile-logos" aria-hidden="true">
                {TILE_LOGOS[chip].map((b) => <BrandLogo key={b.key} brand={b} />)}
              </span>
              <i className="ob2-tile-check" aria-hidden="true"><Icon name="check" size={14} stroke={3} /></i>
            </button>
          )
        })}
      </div>
      <div className="bottom ob2-bottom">
        <ObButton onClick={onContinue} disabled={picks.size === 0}>{t('ob2_continue')}</ObButton>
        <ObSecondary onClick={onSkipPick}>{t('ob2_pick_none')}</ObSecondary>
      </div>
    </>
  )
}

// ---- Screen 3: how it works -----------------------------------------------------------------------------------------
const STEP_PICS = [CardPic, RingPic, CodePic]
function How({ onContinue }) {
  const { t } = useApp()
  const [go, setGo] = useState(false)
  const trust = t('ob_trust').split(' · ')
  useEffect(() => {
    const reduced = (() => { try { return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches } catch { return false } })()
    if (reduced) { setGo(true); return undefined }
    const id = setTimeout(() => setGo(true), 900) // the cards rise once Dib has had his say
    return () => clearTimeout(id)
  }, [])
  return (
    <>
      <DibBubble pose="stash" size={128} layout="side" screen={3} line={t('ob2_how')} />
      <div className={`ob2-steps${go ? ' go' : ''}`}>
        {[1, 2, 3].map((n) => {
          const Pic = STEP_PICS[n - 1]
          return (
            <div className="ob2-step" key={n}>
              <i className="ob2-step-n" aria-hidden="true">{n}</i>
              <div className="ob2-step-tx"><b>{t(`ob_${n}t`)}</b><span>{t(`ob_${n}s`)}</span></div>
              <div className={`ob2-step-pic p${n}`} aria-hidden="true"><Pic /></div>
            </div>
          )
        })}
        <p className="ob2-trust"><b><Icon name="check" size={14} stroke={2.6} />{trust[0]}</b>{trust[1] && <span>{trust[1]}</span>}</p>
      </div>
      <div className="bottom ob2-bottom">
        <ObButton onClick={onContinue}>{t('ob2_continue')}</ObButton>
      </div>
    </>
  )
}

// The three step pictures, the same drawings as today's slides, shown small on the right of each step card.
function CardPic() {
  return (
    <div className="ill-card fan">
      <div className="gcard fl" style={brandGradient(NETFLIX)}><BrandLogo brand={NETFLIX} /></div>
      <div className="gcard fr" style={brandGradient(STARBUCKS)}><BrandLogo brand={STARBUCKS} /></div>
      <div className="gcard front"><BrandLogo brand={STEAM} /><i className="gc-check"><Icon name="check" size={18} stroke={3} /></i></div>
    </div>
  )
}
function RingPic() {
  const { lang } = useApp()
  const r = 88
  const c = 2 * Math.PI * r
  return (
    <div className="ill-ring">
      <svg viewBox="0 0 200 200">
        <circle cx="100" cy="100" r={r} fill="none" stroke="#2b2834" strokeWidth="18" />
        <circle cx="100" cy="100" r={r} fill="none" stroke="#2bc48f" strokeWidth="18" strokeLinecap="round"
          strokeDasharray={c.toFixed(1)} strokeDashoffset={(c * 0.32).toFixed(1)} transform="rotate(-90 100 100)" />
      </svg>
      <div className="ir-mid"><b>{fmtPct(0.68, lang)}</b></div>
    </div>
  )
}
function CodePic() {
  return (
    <div className="ill-code">
      <div className="gcard back"><BrandLogo brand={STEAM} /></div>
      <div className="ccard">
        <b>7KQ4N</b>
        <i className="cc-bolt"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M13.5 2L4 14h7l-1.5 8L19 10h-7z" fill="#fff" /></svg></i>
      </div>
    </div>
  )
}

// ---- Name step (unchanged from today; part 3b replaces it) ----------------------------------------------------------
function NameStep({ onDone }) {
  const { t, walletAddress } = useApp()
  const [value, setValue] = useState('')
  const [doc, setDoc] = useState(null)
  const save = (e) => { audioContext(); e.preventDefault(); setName(value); onDone() }
  return (
    <div className="app">
      <header className="header ob-top">
        <div className="grow"><BrandLockup cream /></div>
      </header>
      <main className="screen ob">
        <form className="ob-name" onSubmit={save}>
          <div className="ob-avatar"><Avatar address={walletAddress} size={104} /><span>{t('name_avatar')}</span></div>
          <h1 className="ob-title">{t('name_title')}</h1>
          <p className="ob-sub">{t('name_sub')}</p>
          <label htmlFor="ob-name" className="sr-only">{t('name_label')}</label>
          <input id="ob-name" className="name-input" type="text" autoComplete="given-name" autoCapitalize="words" maxLength={NAME_MAX}
            placeholder={t('name_placeholder')} value={value} onChange={(e) => setValue(e.target.value)} />
          <div className="bottom">
            <button type="submit" className="btn" disabled={!value.trim()}>{t('ob_start')}</button>
            <button type="button" className="btn ghost" onClick={() => { audioContext(); setName(''); onDone() }}>{t('ob_skip')}</button>
          </div>
          <p className="ob-agree">{t('legal_agree_1')} <button type="button" onClick={() => setDoc('terms')}>{t('legal_agree_terms')}</button> {t('legal_agree_2')} <button type="button" onClick={() => setDoc('privacy')}>{t('legal_agree_privacy')}</button>.</p>
        </form>
        {doc && <Sheet title={t(`legal_${doc}`)} label={t(`legal_${doc}`)} onClose={() => setDoc(null)}><LegalText page={doc} /></Sheet>}
      </main>
    </div>
  )
}
