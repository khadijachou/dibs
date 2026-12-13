import { useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo, Icon, LangSwitch, Sheet, BrandLockup } from '../components/ui.jsx'
import { LegalText } from '../components/LegalText.jsx'
import { NAME_MAX, setName } from '../lib/name.js'
import { fmtNim, fmtPct } from '../lib/format.js'
import { ConsentStep } from '../components/StatsConsent.jsx'
import { Avatar } from '../components/Avatar.jsx'
import { consent } from '../lib/stats.js'
import { audioContext } from '../lib/sound.js'
import { BRANDS } from '../lib/brands.js'

// Cards in the onboarding pictures: their BRANDS entries, so they show the same logos as the rest of the app.
const STEAM = BRANDS.find((b) => b.key === 'steam')
const NETFLIX = BRANDS.find((b) => b.key === 'netflix')
const STARBUCKS = BRANDS.find((b) => b.key === 'starbucks')
// A brand's own gradient (lib/brands.js color[0] to color[1]), for the fan's back cards.
const brandGradient = (b) => ({ background: `linear-gradient(145deg, ${b.color[0]}, ${b.color[1]})` })

// First run: four slides. App.jsx shows them without waiting for the wallet; onDone stores dibs.onboarded. On first run a
// name step follows the last slide, then the usage stats consent (only if never answered); the header Skip and the
// replay from More go straight to the app.
const SLIDES = [
  { key: 1, Ill: CardIll },
  { key: 2, Ill: RingIll },
  { key: 3, Ill: CodeIll },
  { key: 4, Ill: FriendsIll },
]

export default function Onboarding({ onDone, replay = false }) {
  const { t } = useApp()
  const [i, setI] = useState(0)
  const last = i === SLIDES.length - 1
  const trust = t('ob_trust').split(' · ')
  const start = useRef(null)
  const goTo = (k) => setI(Math.max(0, Math.min(SLIDES.length - 1, k)))
  const [step, setStep] = useState('slides') // slides -> name -> consent
  const finishSlides = () => (replay ? onDone() : setStep('name'))
  if (step === 'name') return <NameStep onDone={() => (consent() === null ? setStep('consent') : onDone())} />
  if (step === 'consent') return <ConsentStep onDone={onDone} />

  // Swipe left/right (touch or mouse drag) changes slide.
  const onPointerDown = (e) => { start.current = { x: e.clientX, y: e.clientY } }
  const onPointerUp = (e) => {
    const s = start.current
    start.current = null
    if (!s) return
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) goTo(i + (dx < 0 ? 1 : -1))
  }

  return (
    <div className="app">
      <header className="header ob-top">
        <div className="grow"><BrandLockup cream /></div>
        <LangSwitch />
        <button type="button" className="ob-skip" onClick={onDone}>{t(replay ? 'ob_close' : 'ob_skip')}</button>
      </header>
      <main className="screen ob">
        <div className="ob-view" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { start.current = null }}>
          <div className="ob-track" style={{ transform: `translateX(${-100 * i}%)` }}>
            {SLIDES.map(({ key, Ill }, k) => (
              <section className={`ob-slide${k === i ? ' on' : ''}`} key={key} aria-hidden={k !== i} inert={k !== i}>
                {key === 1 && (
                  <p className="ob-win"><Icon name="sparkle" size={13} /><b>{t('ob_win')}</b><span>{` · ${t('ob_win_sub')}`}</span></p>
                )}
                <div className={`ob-ill${key === 1 ? ' s1' : ''}`} aria-hidden="true"><Ill /></div>
                <h1 className="ob-title">{t(`ob_${key}t`)}</h1>
                <p className="ob-sub">{t(`ob_${key}s`)}</p>
              </section>
            ))}
          </div>
        </div>
        <div className="ob-dots" aria-hidden="true">{SLIDES.map((s, k) => <i key={s.key} className={k === i ? 'on' : ''} />)}</div>
        {/* "You're in control": slide 1 only. On the others it is hidden but keeps its space, so the dots and button never jump. */}
        <p className={`ob-trust${i === 0 ? '' : ' off'}`} aria-hidden={i !== 0}><b><Icon name="check" size={14} stroke={2.6} />{trust[0]}</b>{trust[1] && <span>{trust[1]}</span>}</p>
        <div className="bottom">
          <button type="button" className={`btn ${last ? '' : 'ink'}`} onClick={() => (last ? finishSlides() : goTo(i + 1))}>
            {last ? t(replay ? 'ob_done' : 'ob_start') : t('ob_next')}
          </button>
        </div>
      </main>
    </div>
  )
}

// "What should we call you?": optional, saved on this device only (lib/name.js).
function NameStep({ onDone }) {
  const { t, walletAddress } = useApp()
  const [value, setValue] = useState('')
  const [doc, setDoc] = useState(null) // 'terms' | 'privacy': the sheet opened from the agreement line
  // audioContext() first, inside the tap: the first-run Welcome that follows can then play its sounds.
  const save = (e) => { audioContext(); e.preventDefault(); setName(value); onDone() }
  return (
    <div className="app">
      <header className="header ob-top">
        <div className="grow"><BrandLockup cream /></div>
        <LangSwitch />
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

// (a) a fan of three gift cards (Steam in front, Netflix and Starbucks behind) and two NIM coins. The back cards show
// only their logo via BrandLogo on the brand's own gradient; the Steam front card is exactly as it is everywhere else.
function CardIll() {
  const { t } = useApp()
  return (
    <div className="ill-card fan">
      <i className="coin c1">NIM</i>
      <div className="gcard fl" style={brandGradient(NETFLIX)}><BrandLogo brand={NETFLIX} /></div>
      <div className="gcard fr" style={brandGradient(STARBUCKS)}><BrandLogo brand={STARBUCKS} /></div>
      <div className="gcard front">
        <BrandLogo brand={STEAM} />
        <span className="gc-label">{t('ob_gift')}</span>
        <b className="gc-value">5 USD</b>
        <span className="gc-name">Steam</span>
        <i className="gc-check"><Icon name="check" size={22} stroke={3} /></i>
      </div>
      <i className="coin c2">NIM</i>
    </div>
  )
}

// (b) mint ring at 68 %, "+35.4 NIM earned".
function RingIll() {
  const { t, lang } = useApp()
  const r = 88
  const c = 2 * Math.PI * r
  return (
    <div className="ill-ring">
      <svg viewBox="0 0 200 200">
        <circle cx="100" cy="100" r={r} fill="none" stroke="#2b2834" strokeWidth="18" />
        <circle cx="100" cy="100" r={r} fill="none" stroke="#2bc48f" strokeWidth="18" strokeLinecap="round"
          strokeDasharray={c.toFixed(1)} strokeDashoffset={(c * 0.32).toFixed(1)} transform="rotate(-90 100 100)" />
      </svg>
      <div className="ir-mid">
        <b>{fmtPct(0.68, lang)}</b>
        <span className="ir-earn">{t('ob_earned', { amount: fmtNim(35, lang) })}</span>
      </div>
    </div>
  )
}

// (c) the card and its orange code card.
function CodeIll() {
  const { t } = useApp()
  return (
    <div className="ill-code">
      <div className="gcard back"><BrandLogo brand={STEAM} /></div>
      <div className="ccard">
        <span className="cc-label">{t('done_code')}</span>
        <b>7KQ4N-M2P8V-R9T3W</b>
        <span className="cc-copy">{t('err_copy')}</span>
        <i className="cc-bolt">
          <svg width="26" height="26" viewBox="0 0 24 24"><path d="M13.5 2L4 14h7l-1.5 8L19 10h-7z" fill="#fff" /></svg>
        </i>
      </div>
    </div>
  )
}

// (d) one coral gift card with a butter ribbon and bow, two friends' avatars (fixed invented seeds, never the user's
// wallet and never a real person) and a small mint heart between them. No rank, level, place or number.
function FriendsIll() {
  const { t } = useApp()
  return (
    <div className="ill-friends">
      <div className="gcard gift">
        <span className="gc-label">{t('ob_gift')}</span>
        <i className="rb" aria-hidden="true" />
        <i className="bow" aria-hidden="true"><i className="knot" /></i>
      </div>
      <div className="if-av">
        <Avatar seed="dibs-onb-friend-a" size={64} />
        <span className="if-heart"><Icon name="heartFilled" size={20} /></span>
        <Avatar seed="dibs-onb-friend-b" size={64} />
      </div>
    </div>
  )
}
