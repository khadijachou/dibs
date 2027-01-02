import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { version } from '../../package.json'
import { Icon } from './ui.jsx'
import { ChunkyButton, ChunkyCard } from './chunky.jsx'
import { NEWS } from '../lib/news.js'
import { markNewsSeen } from '../lib/newsSeen.js'

// Privacy, Terms and What's new, in en/fr/es (lib/i18n.js privacy_*, terms_*, news_*). Used by the Legal screen
// (More > Legal) and by the sheets opened from the onboarding agreement line.
// Every sentence must stay true to the code: when what Dibs does with data changes, update the texts and LEGAL_UPDATED.
export const APP_VERSION = version.replace(/\.0$/, '') // "1.0.0" -> "1.0"
export const LEGAL_UPDATED = '2027-01-02'
export const HELP_EMAIL = 'calldibs.contact@gmail.com'
// Sections per page (privacy_1h..7b, terms_1h..7b). Rewards has its own layout since v1.1.12 (screens/Legal.jsx).
const SECTIONS = { privacy: 8, terms: 8 }
// Dibs 2.0 part 20: one icon tile per legal section. More sections than icons on a page => keep cycling. Tones cycle
// coral / mint / butter / grey. Existing icons only (components/ui.jsx): nearest match where no exact glyph exists.
const SEC_ICONS = {
  privacy: ['shield', 'coins', 'gift', 'chart', 'users', 'close'],
  terms: ['gift', 'coins', 'sparkle', 'gift', 'info', 'calendar', 'bulb'],
}
const SEC_TONES = ['coral', 'mint', 'butter', 'grey']
const secId = (page, n) => `rd-sec-${page}-${n}`
// What's new: the release list is in lib/news.js (plain JS, read by the tests and lib/newsSeen.js).
export { NEWS }
const NEWS_SHOWN = 3 // the others wait behind "Show earlier updates"
export const newsItems = (text) => String(text).split('\n').map((x) => x.trim()).filter(Boolean)
const longDate = (d, lang) => new Date(`${d}T12:00:00Z`).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' })

export function LegalText({ page }) {
  const { t, lang } = useApp()
  const foot = <p className="rd-legal-foot">{t('legal_questions', { email: HELP_EMAIL })}</p>
  if (page === 'news') return <News foot={foot} />
  const count = SECTIONS[page] || 0
  const sections = Array.from({ length: count }, (_, i) => i + 1)
  // Section chip: scroll to its section, leaving room for the fullscreen top band (--fs-inset) via scroll-margin-top.
  const jumpTo = (n) => {
    const el = document.getElementById(secId(page, n))
    if (!el) return
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
  }
  return (
    <div className="rd-legal">
      <p className="rd-legal-updated">{t('legal_updated', { date: longDate(LEGAL_UPDATED, lang) })}</p>
      {/* Short version card: the existing intro sentence, labelled, on a mint card. Text unchanged. */}
      <div className="rd-legal-short">
        <span className="rd-legal-short-lab">{t('legal_short')}</span>
        <p>{t(`${page}_lead`)}</p>
      </div>
      {/* One chunky chip per section heading. Tapping scrolls to that section. */}
      <div className="rd-legal-chips">
        {sections.map((n) => (
          <button type="button" key={n} className="rd-legal-chip" onClick={() => jumpTo(n)}>{t(`${page}_${n}h`)}</button>
        ))}
      </div>
      {sections.map((n) => {
        const icon = SEC_ICONS[page][(n - 1) % SEC_ICONS[page].length]
        const tone = SEC_TONES[(n - 1) % SEC_TONES.length]
        const head = (
          <div className="rd-legal-sec-head">
            <span className={`rd-tile ${tone}`} aria-hidden="true"><Icon name={icon} size={20} stroke={2.4} /></span>
            <h3>{t(`${page}_${n}h`)}</h3>
          </div>
        )
        // The Friends privacy section (v1.9.6, laid out v1.9.7): five groups 12px apart, each a small cream lead-in on
        // its own line and the body under it. The first group lists what is kept before the on/off sentence. Text kept.
        if (page === 'privacy' && n === 8) return (
          <ChunkyCard as="section" key={n} id={secId(page, n)} className="rd-legal-sec legal-friends">
            {head}
            <div className="lf-grp">
              <b className="lf-lead">{t('privacy_8b1t')}</b>
              <ul className="lf-list">
                <li>{t('privacy_8b1_a')}</li>
                <li>{t('privacy_8b1_b')}</li>
                <li>{t('privacy_8b1_c')}</li>
              </ul>
              <p>{t('privacy_8b1')}</p>
            </div>
            {[2, 3, 4, 5, 6].map((k) => (
              <div className="lf-grp" key={k}>
                <b className="lf-lead">{t(`privacy_8b${k}t`)}</b>
                <p>{t(`privacy_8b${k}`)}</p>
              </div>
            ))}
          </ChunkyCard>
        )
        return (
          <ChunkyCard as="section" key={n} id={secId(page, n)} className="rd-legal-sec">
            {head}
            <p>{t(`${page}_${n}b`)}</p>
          </ChunkyCard>
        )
      })}
      {foot}
    </div>
  )
}

// What's new as a vertical path: "You're on v…", then one chunky card per release, newest first (coral node with a
// sparkle, coral border and version chip for the current one; track-coloured node and chip for the rest), a butter
// "New" pill on the newest, one bullet per change. Only the 3 newest show; the button under them shows the rest.
// Display only: the seen marker, the "Show earlier updates" handler and the unread rule are unchanged.
function News({ foot }) {
  const { t, lang } = useApp()
  const [all, setAll] = useState(false)
  useEffect(() => { markNewsSeen() }, []) // opened: the dot on More and the bell on the row go away
  const shown = all ? NEWS : NEWS.slice(0, NEWS_SHOWN)
  const hidden = NEWS.length - shown.length
  return (
    <div className="rd-news">
      <p className="rd-news-on"><i aria-hidden="true" />{t('news_on', { v: APP_VERSION })}</p>
      <ol className="rd-news-tl">
        {shown.map((n, i) => (
          <li key={n.key} className={`rd-news-rel${i === 0 ? ' current' : ''}`}>
            <span className="rd-news-node" aria-hidden="true">{i === 0 && <Icon name="sparkle" size={16} stroke={2.4} />}</span>
            <ChunkyCard className="rd-news-card">
              <div className="rd-news-head">
                <span className="rd-news-when">
                  {n.v && <span className="rd-news-pill">v{n.v}</span>}
                  <span className={n.v ? 'rd-news-date' : 'rd-news-date solo'}>{longDate(n.date, lang)}</span>
                </span>
                {i === 0 && <span className="rd-news-new">{t('news_new')}</span>}
              </div>
              <ul className="rd-news-items">{newsItems(t(n.key)).map((it, j) => <li key={j}>{it}</li>)}</ul>
            </ChunkyCard>
          </li>
        ))}
      </ol>
      {hidden > 0 && <ChunkyButton variant="secondary" size={52} className="rd-news-more" onClick={() => setAll(true)}>{t('news_earlier', { n: hidden })}</ChunkyButton>}
      {foot}
    </div>
  )
}
