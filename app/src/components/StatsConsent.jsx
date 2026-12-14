// Usage stats UI (Round 2E): the consent step, the one-time Goals card, the Settings row and the More numbers card.
// Nothing is sent until the user taps Share stats (lib/stats.js). No pre-ticked choice anywhere.
import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { Icon } from './ui.jsx'
import { consent, numbersPageUrl, publicNumbers, setConsent } from '../lib/stats.js'
import { fmtNim } from '../lib/format.js'

export const ShieldCheck = ({ size = 34 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" /><path d="M8.8 12.2l2.2 2.2 4.2-4.4" />
  </svg>
)
// Dibs 2.0: the onboarding consent step moved into the Dib flow (screens/Onboarding.jsx screen 5), so the old
// standalone ConsentStep is gone. StatsCard, StatsSetting and NumbersCard below are still used (Home, Preferences, More).

// Goals tab, once, for users who finished onboarding before this step existed. Gone after either answer.
export function StatsCard() {
  const { t } = useApp()
  const [asked, setAsked] = useState(() => consent() !== null)
  if (asked) return null
  const answer = (v) => { setConsent(v); setAsked(true) }
  return (
    <section className="stats-card">
      <div className="sc-head"><span className="sc-icon"><ShieldCheck size={20} /></span><b>{t('stats_title')}</b></div>
      <p>{t('stats_card_body')}</p>
      <div className="sc-btns">
        <button type="button" className="btn small" onClick={() => answer('yes')}>{t('stats_yes')}</button>
        <button type="button" className="btn small ghost" onClick={() => answer('no')}>{t('stats_no')}</button>
      </div>
      <a className="sc-link" href={numbersPageUrl()} target="_blank" rel="noopener noreferrer">{t('bj_numbers')} ›</a>
    </section>
  )
}

// More > Preferences: the switch (on = yes, off = no from now on). v1.1.12: no Delete what was shared button here
// (lib/stats.js deleteShared and the server endpoint stay as they are).
export function StatsSetting() {
  const { t } = useApp()
  const [on, setOn] = useState(() => consent() === 'yes')
  const toggle = () => { const next = !on; setConsent(next ? 'yes' : 'no'); setOn(next) }
  // Dibs 2.0 part 20: the Preferences Privacy row in the reading-pages style (a grey chart tile, the "See Dibs in
  // numbers" link in mint). Display only: the toggle keeps its role, label and handler; consent still sends nothing
  // until the switch is turned on (lib/stats.js).
  return (
    <div className="rd-row">
      <span className="rd-tile grey" aria-hidden="true"><Icon name="chart" size={20} stroke={2.4} /></span>
      <span className="rd-row-tx">
        <b>{t('stats_setting')}</b><small>{t('stats_setting_sub')}</small>
        <a className="rd-numbers" href={numbersPageUrl()} target="_blank" rel="noopener noreferrer">{t('bj_numbers')} ›</a>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label={t('stats_setting')} className={`rd-sw${on ? ' on' : ''}`} onClick={toggle}><i /></button>
    </div>
  )
}

// More, first card: the public totals. Hidden while loading and when the server cannot be reached.
export function NumbersCard() {
  const { t, lang } = useApp()
  const [n, setN] = useState(null)
  useEffect(() => {
    let live = true
    publicNumbers().then((d) => { if (live && d && typeof d.people === 'number') setN(d) })
    return () => { live = false }
  }, [])
  if (!n) return null
  const num = (v) => fmtNim(Math.round(v || 0), lang)
  return (
    <section className="numbers-card">
      <div className="nc-head">
        <h3>{t('numbers_title')}</h3>
        <span className="nc-live"><i aria-hidden="true" />{t('numbers_live')}</span>
      </div>
      <div className="nc-grid">
        <div><b>{num(n.people)}</b><span>{t('numbers_people')}</span></div>
        <div><b>{num(n.savers)}</b><span>{t('numbers_savers')}</span></div>
        <div><b className="mint">{num(n.nimAddedVerified)}</b><span>{t('stats_item_nim')}</span></div>
        <div><b className="butter">{num(n.cardsBought)}</b><span>{t('stats_item_cards')}</span></div>
      </div>
      <a className="nc-all" href={numbersPageUrl()} target="_blank" rel="noopener noreferrer">{t('see_all')} ›</a>
    </section>
  )
}
