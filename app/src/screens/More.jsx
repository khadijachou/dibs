import { useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Header, Icon } from '../components/ui.jsx'
import { ChunkyCard } from '../components/chunky.jsx'
import { NAME_MAX, getName, setName } from '../lib/name.js'
import { catalogBrands } from '../lib/brands.js'
import { NumbersCard } from '../components/StatsConsent.jsx'
import { prefCount } from '../lib/prefs.js'
import { siX } from 'simple-icons'
import { APP_VERSION, HELP_EMAIL } from '../components/LegalText.jsx'
import { copyText } from '../lib/clipboard.js'
import { OPEN_IN_NIMIQ_PAY } from '../lib/config.js'
import { FAQ } from './Faq.jsx'
import { DiagnosticsButton } from '../components/Diagnostics.jsx'
import { useUnreadNews } from '../lib/newsSeen.js'
import { PROGRAM_END, active as rewardsActive } from '../lib/rewards.js'

const X_URL = 'https://x.com/calldibs_app'
const WEB_URL = 'https://calldibs-ashen.vercel.app/'
// The Rewards row's tag: the program's last day, short ("Nov 30", "30 nov.", "30 nov").
const endShort = (lang) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(PROGRAM_END))

// Share Dibs: an arrow out of a tray.
const ShareIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 15V3" /><path d="M7.5 7.5 12 3l4.5 4.5" /><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12" />
  </svg>
)

// Your accounts: a card.
const CardIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h4" />
  </svg>
)

// Preferences: three sliders.
const SlidersIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
  </svg>
)

// Terms: a page with a folded corner.
const DocIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" />
  </svg>
)

// Rewards: a gift.
const GiftIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="8" width="18" height="5" rx="1" /><path d="M5 13v8h14v-8M12 8v13M12 8C10 4 6 4 7 7c.5 1.5 3 1 5 1zM12 8c2-4 6-4 5-1-.5 1.5-3 1-5 1z" />
  </svg>
)

// The X logo (simple-icons, official glyph). Never redrawn.
const XIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={siX.path} /></svg>
)

// Visit our website: a globe (a circle, a horizontal line and a meridian).
const GlobeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
  </svg>
)

// An arrow pointing up and out: the row opens outside the app. A stroke icon: text arrows turn into emoji on iOS.
const OutIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 17 17 7" /><path d="M8 7h9v9" />
  </svg>
)

// One row in a grouped card (Dibs 2.0 part 12): a 38 px icon tile on a solid edge (tone), a title and a one-line sub,
// an optional trailing pill, then a chevron (or the external arrow for a link that leaves the app). A link when href is
// set (the X and website rows), else a button. Every row keeps the destination and behaviour it had as a .sheet-row.
function MoreRow({ tone, icon, title, sub, onClick, href, trailing = null, dot = false, className = '' }) {
  const inner = (
    <>
      <span className={`m2-ic m2-${tone}`} aria-hidden="true">{icon}{dot && <i className="m2-dot" />}</span>
      <span className="m2-tx"><b>{title}</b><small>{sub}</small></span>
      {trailing}
      <span className={`chev${href ? ' ext' : ''}`} aria-hidden="true">{href ? <OutIcon /> : <Icon name="chevron" size={18} stroke={2.4} />}</span>
    </>
  )
  const cls = `m2-row${className ? ` ${className}` : ''}`
  if (href) return <a className={cls} href={href} target="_blank" rel="noopener noreferrer" onClick={onClick}>{inner}</a>
  return <button type="button" className={cls} onClick={onClick}>{inner}</button>
}

// A grouped section: a title outside (Poppins 700 18), then one ChunkyCard whose rows are split by a track line.
function MoreSection({ title, children }) {
  return (
    <section className="m2-sec">
      <h3 className="m2-head">{title}</h3>
      <ChunkyCard className="m2-card">{children}</ChunkyCard>
    </section>
  )
}

export default function More() {
  const { t, lang, go, showHowTo, toast } = useApp()
  const unread = useUnreadNews()
  const nPrefs = prefCount()
  const nBrands = catalogBrands().length
  const followX = () => { copyText(X_URL).then((ok) => { if (ok) toast(t('follow_copied')) }) }
  const copyEmail = async () => { if (await copyText(HELP_EMAIL)) toast(t('help_copied')) }
  // Share Dibs: the system share sheet where there is one, else copy the text and link. Nothing goes to our server.
  // The shared link opens Dibs in Nimiq Pay in one tap (lib/config.js), never the bare browser address.
  const shareDibs = async () => {
    const url = OPEN_IN_NIMIQ_PAY
    const text = t('share_text')
    if (navigator.share) {
      try { await navigator.share({ title: 'Dibs', text, url }); return } catch (e) { if (e?.name === 'AbortError') return }
    }
    if (await copyText(`${text} ${url}`)) toast(t('share_copied'))
  }

  return (
    <>
      <Header />
      <main className="screen">
        <h2 className="title sv-title">{t('tab_more')}</h2>
        <NumbersCard />

        {/* Rewards (v1.1.12): its own highlighted card, with the program's end date. Gone once the program is over. */}
        {rewardsActive() && (
          <section className="m2-sec">
            <ChunkyCard className="m2-card m2-reward">
              <MoreRow tone="butter" icon={<GiftIcon />} title={t('legal_rewards')} sub={t('legal_rewards_sub')}
                onClick={() => go('legal', { page: 'rewards' })}
                trailing={<i className="rw-tag">{t('rw_until', { date: endShort(lang) })}</i>} />
            </ChunkyCard>
          </section>
        )}

        <MoreSection title={t('more_discover')}>
          <MoreRow tone="coral" icon={<Icon name="sparkle" size={18} stroke={2} />} title={t('more_howto')} sub={t('more_howto_sub')} onClick={showHowTo} />
          <MoreRow tone="butter" icon={<Icon name="bag" size={18} stroke={2} />} title={t('browse_more')}
            sub={t(nBrands === 1 ? 'browse_more_sub_one' : 'browse_more_sub_other', { count: nBrands })} onClick={() => go('browse')} />
          <MoreRow tone="mint" icon={<Icon name="info" size={18} stroke={2} />} title={t('more_faq')} sub={t('faq_row_sub', { n: FAQ.length })} onClick={() => go('faq')} />
        </MoreSection>

        <MoreSection title={t('more_community')}>
          <MoreRow tone="coral" icon={<ShareIcon />} title={t('share_row')} sub={t('share_row_sub')} onClick={shareDibs} />
          {/* Inside Nimiq Pay a link to x.com opens nothing (the same plain link opens nimiq.watch from History), so the tap
              copies it and the second line says so. No preventDefault, so X opens in a new tab where links work. */}
          <MoreRow tone="ink" icon={<XIcon />} title={t('follow_row')} sub={t('follow_row_sub')} href={X_URL} onClick={followX} />
          {/* Inside Nimiq Pay the tap opens our website directly, so this is a plain link: no onClick, it just opens in a new tab. */}
          <MoreRow tone="mint" icon={<GlobeIcon />} title={t('web_row')} sub={t('web_sub')} href={WEB_URL} />
        </MoreSection>

        <MoreSection title={t('more_settings')}>
          <NameRow />
          <MoreRow tone="butter" icon={<CardIcon />} title={t('accounts_row')} sub={nPrefs ? t('accounts_row_sub', { n: nPrefs }) : t('accounts_row_none')} onClick={() => go('accounts')} />
          <MoreRow tone="grey" icon={<SlidersIcon />} title={t('prefs_row')} sub={t('prefs_row_sub')} onClick={() => go('prefs')} />
        </MoreSection>

        <MoreSection title={t('more_about')}>
          {/* Unread important news: the coral dot on the bell tile and the "New" pill before the chevron. Same rules as before. */}
          <MoreRow tone="coral" className="m2-news" icon={<Icon name="bell" size={18} stroke={2} />} dot={!!unread}
            title={t('legal_news')} sub={unread?.sum ? t(unread.sum, { n: unread.n }) : t('legal_news_sub', { v: APP_VERSION })}
            trailing={unread ? <i className="m2-new">{t('news_new')}</i> : null}
            onClick={() => go('legal', { page: 'news' })} />
          <MoreRow tone="mint" icon={<Icon name="shield" size={18} stroke={2} />} title={t('legal_privacy')} sub={t('legal_privacy_sub')} onClick={() => go('legal', { page: 'privacy' })} />
          <MoreRow tone="grey" icon={<DocIcon />} title={t('legal_terms')} sub={t('legal_terms_sub')} onClick={() => go('legal', { page: 'terms' })} />
        </MoreSection>

        <section className="m2-sec">
          <h3 className="m2-head">{t('help_title')}</h3>
          <ChunkyCard className="m2-card m2-help">
            <p className="m2-help-body">{t('help_body')}</p>
            <button type="button" className="m2-email" aria-label={t('help_email')} onClick={copyEmail}>{HELP_EMAIL}</button>
            <DiagnosticsButton />
          </ChunkyCard>
        </section>

        <p className="legal-version">{t('legal_version', { v: APP_VERSION })}</p>
      </main>
    </>
  )
}

// Your name: a normal row at rest (coral person tile, title "Your name", the saved name or "Add your name" as the sub),
// an inline field while editing. Same dibs.name as onboarding. Saves on blur or Enter, Escape cancels.
function NameRow() {
  const { t } = useApp()
  const [name, setNameState] = useState(getName)
  const [draft, setDraft] = useState(null) // null = resting
  const input = useRef(null)
  const cancelled = useRef(false)
  const clearing = useRef(false) // the × was pressed: the blur it causes must not close the field

  const open = () => {
    if (draft !== null) return
    cancelled.current = false
    setDraft(name)
    // iOS only opens the keyboard for a focus made inside the tap itself: the input is always mounted
    // (invisible but focusable at rest, see .m2-name in theme-dark.css), so focus it here, synchronously, then put the cursor at the end.
    const el = input.current
    if (el) {
      el.value = name
      el.focus()
      const end = el.value.length
      try { el.setSelectionRange(end, end) } catch { /* some input types refuse it */ }
    }
  }
  const finish = () => {
    if (clearing.current) return
    if (!cancelled.current) setNameState(setName(input.current?.value ?? draft ?? ''))
    cancelled.current = false
    setDraft(null)
  }
  const onKey = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); input.current?.blur() }
    if (e.key === 'Escape') { e.preventDefault(); cancelled.current = true; input.current?.blur() }
  }
  const clear = (e) => {
    e.stopPropagation()
    clearing.current = false
    setDraft('')
    input.current?.focus() // inside the tap, so the keyboard stays open
  }

  const editing = draft !== null
  return (
    <div className={`m2-row m2-name${editing ? ' editing' : ''}`} onClick={open}>
      <span className="m2-ic m2-coral" aria-hidden="true"><Icon name="tabProfile" size={18} stroke={2} /></span>
      <span className="m2-tx">
        <b>{t('name_label')}</b>
        {!editing && <small className={name ? '' : 'empty'}>{name || t('prof_add_name')}</small>}
        <div className="name-edit">
          <input ref={input} id="set-name" type="text" autoComplete="given-name" autoCapitalize="words" enterKeyHint="done" maxLength={NAME_MAX}
            placeholder={t('name_placeholder')} value={draft ?? ''} tabIndex={editing ? 0 : -1}
            onChange={(e) => setDraft(e.target.value)} onBlur={finish} onKeyDown={onKey} />
          {editing && draft && (
            <button type="button" className="name-clear" aria-label={t('name_clear')}
              onPointerDown={() => { clearing.current = true }} onPointerCancel={() => { clearing.current = false }} onMouseDown={(e) => e.preventDefault()} onClick={clear}>×</button>
          )}
        </div>
      </span>
      {!editing && <span className="chev" aria-hidden="true"><Icon name="chevron" size={18} stroke={2.4} /></span>}
    </div>
  )
}
