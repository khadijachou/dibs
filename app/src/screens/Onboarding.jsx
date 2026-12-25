import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo, Icon, Sheet } from '../components/ui.jsx'
import { LegalText } from '../components/LegalText.jsx'
import { NAME_MAX, getName, setName } from '../lib/name.js'
import { fmtPct } from '../lib/format.js'
import { AnimalAvatar } from '../components/Avatar.jsx'
import { holidayHatOn } from '../lib/holidayState.js'
import { AvatarRow } from '../components/AvatarParts.jsx'
import { setAvatar, storedAvatar, defaultAvatarFor } from '../lib/avatars.js'
import { numbersPageUrl, setConsent } from '../lib/stats.js'
import { playTick } from '../lib/sound.js'
import { BRANDS } from '../lib/brands.js'
import { ObBar, ObButton, ObSecondary, DibBubble } from '../components/ObFrame.jsx'
import { DIB_SCREENS, stopVoice, words } from '../lib/dibVoice.js'
import { readObCats, writeObCats } from '../lib/obCats.js'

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

// First run (Dibs 2.0): Dib says hello (1), asks what you are saving for (2), shows how it works (3), asks your name
// (4) and whether to count you (5), then greets you and sends you off (6). The header Skip (screens 1 to 5) ends it
// straight away; Back steps one screen; the replay from More shows screens 1 to 3 only and closes on screen 3.
// Display only: no deposit, unlock, payment or server call here. The name stays on the phone (lib/name.js), the stats
// answer only sets consent (lib/stats.js: nothing is sent before Share stats), the picks stay on the phone (dibs.ob.cats).
export default function Onboarding({ onDone, replay = false }) {
  const [step, setStep] = useState(1) // 1..6 (1..3 on replay)
  const [dir, setDir] = useState('next') // the entering screen slides in from this side
  const [picks, setPicks] = useState(() => new Set(readObCats())) // chip keys; seeded from the saved picks (for replay)
  const total = replay ? 3 : 6

  const leave = () => { stopVoice(); onDone() } // Skip, or close after the replay
  const goStep = (n, d) => { setDir(d); setStep(n) }
  const toggle = (chip) => setPicks((prev) => {
    const next = new Set(prev)
    if (next.has(chip)) { next.delete(chip); playTick(true) } else { next.add(chip); playTick(false) }
    return next
  })
  // Leaving screen 2 saves the picks on the phone (an empty pick removes the key). On a replay this writes back the
  // same value unless the user changed the picks, so the catalogue order is only touched when they actually re-pick.
  const leavePick = () => { writeObCats(picks); goStep(3, 'next') }
  // Screen 3: the first run goes on to the name step; the replay (screens 1 to 3 only) closes here.
  const afterHow = () => { stopVoice(); replay ? onDone() : goStep(4, 'next') }
  // Screen 6 Get started: finish and open the catalogue when the user picked categories (their brands come first,
  // lib/obCats.js), else the app's usual first screen.
  const finish = () => { stopVoice(); onDone(picks.size ? { open: 'catalog' } : undefined) }

  return (
    <div className="app ob2-app">
      <ObBar step={step} total={total} onBack={step > 1 ? () => goStep(step - 1, 'back') : null} onSkip={step < 6 ? leave : null} />
      <main className={`screen ob2 ob2-enter-${dir}`} key={step}>
        {step === 1 && <Hello onContinue={() => goStep(2, 'next')} />}
        {step === 2 && (
          <Pick picks={picks} onToggle={toggle} onContinue={leavePick} onSkipPick={leavePick} />
        )}
        {step === 3 && <How onContinue={afterHow} replay={replay} />}
        {step === 4 && <NameStep onContinue={() => goStep(5, 'next')} />}
        {step === 5 && <StatsStep onContinue={() => goStep(6, 'next')} />}
        {step === 6 && <Ready onStart={finish} />}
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
function How({ onContinue, replay }) {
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
        {/* On a replay (screens 1 to 3 only) this is the last screen, so the button closes. */}
        <ObButton onClick={onContinue}>{t(replay ? 'ob_close' : 'ob2_continue')}</ObButton>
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

// ---- Screen 4: your name --------------------------------------------------------------------------------------------
// The soft keyboard overlays the page without changing the layout viewport, so visualViewport shrinks while
// window.innerHeight does not: a big gap means the keyboard is up. When it is, Dib and the bubble line shrink (CSS
// .ob2-kb) so the field, Continue and the bubble all stay in view.
const KB_GAP = 150
function useKeyboardOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return undefined
    const onResize = () => setOpen(window.innerHeight - vv.height > KB_GAP)
    vv.addEventListener('resize', onResize)
    onResize()
    return () => vv.removeEventListener('resize', onResize)
  }, [])
  return open
}

function NameStep({ onContinue }) {
  const { t, address, walletAddress } = useApp()
  const [value, setValue] = useState(() => getName()) // seeded on a replay-style return; empty on first run
  // The avatar choice: a stored one if the user already picked (replay return), else the default for this phone (a
  // random animal for a brand-new user, Nimiq Pay for an existing one). Chosen once, saved when the name is confirmed.
  const [avatar, setAv] = useState(() => storedAvatar() || defaultAvatarFor(address))
  const [doc, setDoc] = useState(null)
  const kb = useKeyboardOpen()
  const filled = Boolean(value.trim())
  const save = () => { setAvatar(avatar); setName(value); onContinue() }
  const skip = () => { setAvatar(avatar); setName(''); onContinue() } // Not now: no name, keep the avatar, go on
  return (
    <>
      <DibBubble pose="mascot" size={kb ? 90 : 170} layout="big" screen={4} line={t('ob2_name')} next={5} className={kb ? 'ob2-kb' : ''} />
      <p className="ob2-name-sub">{t('name_sub')}</p>
      {!kb && <AvatarRow value={avatar} onPick={setAv} address={walletAddress} />}
      <form className="ob2-name-form" onSubmit={(e) => { e.preventDefault(); if (filled) save() }}>
        <label htmlFor="ob2-name" className="sr-only">{t('name_label')}</label>
        <div className={`ob2-field${filled ? ' filled' : ''}`}>
          <span className="ob2-field-av" aria-hidden="true"><AnimalAvatar choice={avatar} address={walletAddress} size={34} hat={holidayHatOn()} /></span>
          <input id="ob2-name" type="text" autoComplete="given-name" autoCapitalize="words" maxLength={NAME_MAX}
            placeholder={t('name_placeholder')} value={value} onChange={(e) => setValue(e.target.value)} enterKeyHint="done" />
        </div>
      </form>
      <div className="bottom ob2-bottom">
        <ObButton onClick={save} disabled={!filled}>{t('ob2_continue')}</ObButton>
        <ObSecondary onClick={skip}>{t('ob2_not_now')}</ObSecondary>
        <p className="ob2-agree">{t('legal_agree_1')} <button type="button" onClick={() => setDoc('terms')}>{t('legal_agree_terms')}</button> {t('legal_agree_2')} <button type="button" onClick={() => setDoc('privacy')}>{t('legal_agree_privacy')}</button>.</p>
      </div>
      {doc && <Sheet title={t(`legal_${doc}`)} label={t(`legal_${doc}`)} onClose={() => setDoc(null)}><LegalText page={doc} /></Sheet>}
    </>
  )
}

// ---- Screen 5: count me in? -----------------------------------------------------------------------------------------
const Tick = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
)
const Cross = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
)

function StatsStep({ onContinue }) {
  const { t } = useApp()
  // Same consent logic as today: nothing is sent before an answer, neither button is pre-selected (lib/stats.js).
  const answer = (v) => { setConsent(v); onContinue() }
  return (
    <>
      <DibBubble pose="mascot" size={112} layout="side" screen={5} line={t('ob2_stats')} next={6} />
      <section className="consent-card ob2-consent">
        <h2 className="ch c-yes">{t('stats_shared_h')}</h2>
        <p className="cl c-yes"><Tick />{t('stats_item_goals')}</p>
        <p className="cl c-yes"><Tick />{t('stats_item_nim')}</p>
        <p className="cl c-yes"><Tick />{t('stats_item_cards')}</p>
        <h2 className="ch c-no">{t('stats_never_h')}</h2>
        <p className="cl c-no"><Cross />{t('stats_never')}</p>
      </section>
      <p className="consent-note">{t('stats_how')}</p>
      <p className="consent-note">{t('stats_later')}</p>
      <a className="sc-link" href={numbersPageUrl()} target="_blank" rel="noopener noreferrer">{t('bj_numbers')} ›</a>
      <div className="bottom ob2-bottom">
        <ObButton onClick={() => answer('yes')}>{t('stats_yes')}</ObButton>
        <ObButton outline onClick={() => answer('no')}>{t('stats_no')}</ObButton>
      </div>
    </>
  )
}

// ---- Screen 6: ready ------------------------------------------------------------------------------------------------
// The voice file says the anonymous line (no name). When a name is saved, the shown line carries it and those extra
// words ride the first voice window, so the name types into the pause the voice leaves after the greeting.
function readyPhrase(lang, line) {
  const base = DIB_SCREENS[6]?.[lang]
  if (!base?.counts) return null
  const extra = words(line).length - base.counts.reduce((a, b) => a + b, 0)
  if (extra <= 0) return base
  const counts = base.counts.slice()
  counts[0] += extra
  return { times: base.times, counts }
}
function Ready({ onStart }) {
  const { t, lang } = useApp()
  const name = getName()
  const line = name ? t('ob2_ready', { name }) : t('ob2_ready_anon')
  return (
    <>
      <DibBubble pose="cheer" size={250} layout="big" screen={6} line={line} phrase={name ? readyPhrase(lang, line) : null} />
      <div className="bottom ob2-bottom">
        <ObButton onClick={onStart}>{t('ob_start')}</ObButton>
      </div>
    </>
  )
}
