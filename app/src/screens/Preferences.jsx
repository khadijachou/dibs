import { useState } from 'react'
import { useApp } from '../App.jsx'
import { Header, Icon, useCurrencyChoice } from '../components/ui.jsx'
import { ChunkyCard } from '../components/chunky.jsx'
import { StatsSetting } from '../components/StatsConsent.jsx'
import { audioContext, playTing } from '../lib/sound.js'
import { getThemeChoice, setTheme, THEMES } from '../lib/theme.js'
import { CURRENCIES, setCurrency } from '../lib/currency.js'
import { enabled as friendsEnabled, isOn as friendsIsOn, getVis as friendsVis, visSummary } from '../lib/friends.js'

// The three languages, same list as the shared LangSwitch (components/ui.jsx): shown here as chunky choice buttons.
const LANGS = ['en', 'fr', 'es']

// Sound is on unless the user turned it off: dibs.sound missing (a new user) = on, as in lib/sound.js.
const soundOn = () => { try { return localStorage.getItem('dibs.sound') !== 'off' } catch { return true } }
// Reward moments (v1.10.3): on unless turned off, dibs.rewardMoment missing = on, like Sound.
const momentOn = () => { try { return localStorage.getItem('dibs.rewardMoment') !== 'off' } catch { return true } }

// A half-filled circle for Auto (the Icon set has no such glyph): a plain inline SVG, like the others in ui.jsx.
const AutoThemeIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
    <path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" />
  </svg>
)
// The same icons the old header toggle used: sun for Light, moon for Dark, the half circle for Auto.
const THEME_ICON = { dark: <Icon name="moon" size={14} stroke={2} />, light: <Icon name="sun" size={14} stroke={2} />, auto: <AutoThemeIcon /> }

// More > Preferences (Dibs 2.0 part 20, the reading pages in the 2.0 style). Three groups: Look and language (language,
// appearance, currency), Sounds and moments (sound with its test button, reward moments) and Privacy (Share usage stats,
// and Who sees what when Friends is on). Display only: every setting keeps its exact handler, role and labels.
export default function Preferences() {
  const { t, go, back, canGoBack, lang, setLang } = useApp()
  const showWho = friendsEnabled() && friendsIsOn()
  const whoN = visSummary(friendsVis()).n
  const [sound, setSound] = useState(soundOn)
  const [moment, setMoment] = useState(momentOn)
  const [theme, setThemeState] = useState(getThemeChoice) // the stored choice: 'dark', 'light' or 'auto'
  const currency = useCurrencyChoice()
  const toggleSound = () => {
    const next = !sound
    try { localStorage.setItem('dibs.sound', next ? 'on' : 'off') } catch { /* private mode */ }
    setSound(next)
  }
  const toggleMoment = () => {
    const next = !moment
    try { localStorage.setItem('dibs.rewardMoment', next ? 'on' : 'off') } catch { /* private mode */ }
    setMoment(next)
  }
  return (
    <>
      <Header onBack={canGoBack ? back : undefined} />
      <main className="screen">
        <h2 className="title rd-title">{t('prefs_title')}</h2>

        <h3 className="rd-gh">{t('prefs_g_look')}</h3>
        <ChunkyCard className="rd-card">
          {/* Language: the chunky choice buttons sit on the row's right. Same setLang / aria-pressed as LangSwitch. */}
          <div className="rd-row">
            <span className="rd-tile mint" aria-hidden="true"><Icon name="info" size={20} stroke={2.4} /></span>
            <span className="rd-row-tx"><b>{t('lang_label')}</b></span>
            <div className="rd-seg" role="group" aria-label={t('lang_label')}>
              {LANGS.map((l) => (
                <button type="button" key={l} lang={l} aria-pressed={l === lang} className={`rd-choice${l === lang ? ' on' : ''}`}
                  onClick={() => setLang(l)}>{l.toUpperCase()}</button>
              ))}
            </div>
          </div>
          {/* Appearance: the choices go full width under the row text. */}
          <div className="rd-row rd-row-col">
            <div className="rd-row-top">
              <span className="rd-tile butter" aria-hidden="true"><Icon name="sun" size={20} stroke={2.4} /></span>
              <span className="rd-row-tx"><b>{t('prefs_theme')}</b><small>{t('prefs_theme_sub')}</small></span>
            </div>
            <div className="rd-seg rd-seg-full rd-seg-icons" role="group" aria-label={t('prefs_theme')}>
              {THEMES.map((th) => (
                <button type="button" key={th} aria-pressed={th === theme} className={`rd-choice${th === theme ? ' on' : ''}`}
                  onClick={() => { setTheme(th); setThemeState(th) }}><span className="rd-choice-ico" aria-hidden="true">{THEME_ICON[th]}</span>{t(`theme_${th}`)}</button>
              ))}
            </div>
          </div>
          {/* Currency: the choices go full width under the row text, all on one line. */}
          <div className="rd-row rd-row-col">
            <div className="rd-row-top">
              <span className="rd-tile coral" aria-hidden="true"><Icon name="coins" size={20} stroke={2.4} /></span>
              <span className="rd-row-tx"><b>{t('prefs_currency')}</b><small>{t('prefs_currency_sub')}</small></span>
            </div>
            <div className="rd-seg rd-seg-full" role="group" aria-label={t('prefs_currency')}>
              {CURRENCIES.map((c) => (
                <button type="button" key={c} aria-pressed={c === currency} className={`rd-choice${c === currency ? ' on' : ''}`}
                  onClick={() => setCurrency(c)}>{c === 'auto' ? t('currency_auto') : c}</button>
              ))}
            </div>
          </div>
        </ChunkyCard>

        <h3 className="rd-gh">{t('prefs_g_sound')}</h3>
        <ChunkyCard className="rd-card">
          <div className="rd-row">
            <span className="rd-tile coral" aria-hidden="true"><Icon name="speaker" size={20} stroke={2.4} /></span>
            <span className="rd-row-tx"><b>{t('more_sound')}</b></span>
            <span className="rd-sound-ctl">
              {/* From the tap: audioContext() creates or resumes the shared context, then the ting plays on it. */}
              {sound && <button type="button" className="rd-sound-test" aria-label={t('sound_test')} onClick={() => { audioContext(); playTing() }}><Icon name="speaker" size={18} /></button>}
              <button type="button" role="switch" aria-checked={sound} aria-label={t('more_sound')} className={`rd-sw${sound ? ' on' : ''}`} onClick={toggleSound}><i /></button>
            </span>
          </div>
          {/* Reward moments (v1.10.3): the once-a-day popup when the pool added to your savings since your last visit. */}
          <div className="rd-row">
            <span className="rd-tile mint" aria-hidden="true"><Icon name="gift" size={20} stroke={2.4} /></span>
            <span className="rd-row-tx"><b>{t('po_m_pref')}</b><small>{t('po_m_pref_sub')}</small></span>
            <button type="button" role="switch" aria-checked={moment} aria-label={t('po_m_pref')} className={`rd-sw${moment ? ' on' : ''}`} onClick={toggleMoment}><i /></button>
          </div>
        </ChunkyCard>

        <h3 className="rd-gh">{t('prefs_g_privacy')}</h3>
        <ChunkyCard className="rd-card">
          <StatsSetting />
          {showWho && (
            <button type="button" className="rd-row rd-row-link" onClick={() => go('friendProfile', { me: true })}>
              <span className="rd-tile grey" aria-hidden="true"><Icon name="eye" size={20} stroke={2.4} /></span>
              <span className="rd-row-tx"><b>{t('frd_who')}</b><small>{t('pref_who_sub')}</small></span>
              <span className="chev" aria-hidden="true">›</span>
            </button>
          )}
        </ChunkyCard>
      </main>
    </>
  )
}
