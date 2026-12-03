import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { version } from '../../package.json'
import { NEWS } from '../lib/news.js'
import { markNewsSeen } from '../lib/newsSeen.js'

// Privacy, Terms and What's new, in en/fr/es (lib/i18n.js privacy_*, terms_*, news_*). Used by the Legal screen
// (More > Legal) and by the sheets opened from the onboarding agreement line.
// Every sentence must stay true to the code: when what Dibs does with data changes, update the texts and LEGAL_UPDATED.
export const APP_VERSION = version.replace(/\.0$/, '') // "1.0.0" -> "1.0"
export const LEGAL_UPDATED = '2026-11-15'
export const HELP_EMAIL = 'calldibs.contact@gmail.com'
// Sections per page (privacy_1h..7b, terms_1h..7b). Rewards has its own layout since v1.1.12 (screens/Legal.jsx).
const SECTIONS = { privacy: 8, terms: 7 }
// What's new: the release list is in lib/news.js (plain JS, read by the tests and lib/newsSeen.js).
export { NEWS }
const NEWS_SHOWN = 3 // the others wait behind "Show earlier updates"
export const newsItems = (text) => String(text).split('\n').map((x) => x.trim()).filter(Boolean)
const longDate = (d, lang) => new Date(`${d}T12:00:00Z`).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' })

export function LegalText({ page }) {
  const { t, lang } = useApp()
  const foot = <p className="legal-date">{t('legal_questions', { email: HELP_EMAIL })}</p>
  if (page === 'news') return <News foot={foot} />
  return (
    <div className="legal">
      <p className="legal-date">{t('legal_updated', { date: longDate(LEGAL_UPDATED, lang) })}</p>
      <p className="legal-lead">{t(`${page}_lead`)}</p>
      {Array.from({ length: SECTIONS[page] || 0 }, (_, i) => {
        const n = i + 1
        // The Friends privacy section (v1.9.6, laid out v1.9.7): five groups 12px apart, each a small cream lead-in on
        // its own line and the body under it. The first group lists what is kept before the on/off sentence.
        if (page === 'privacy' && n === 8) return (
          <section key={i} className="legal-friends">
            <h3>{t('privacy_8h')}</h3>
            <div className="lf-grp">
              <b className="lf-lead">{t('privacy_8b1t')}</b>
              <ul className="lf-list">
                <li>{t('privacy_8b1_a')}</li>
                <li>{t('privacy_8b1_b')}</li>
                <li>{t('privacy_8b1_c')}</li>
              </ul>
              <p>{t('privacy_8b1')}</p>
            </div>
            {[2, 3, 4, 5].map((k) => (
              <div className="lf-grp" key={k}>
                <b className="lf-lead">{t(`privacy_8b${k}t`)}</b>
                <p>{t(`privacy_8b${k}`)}</p>
              </div>
            ))}
          </section>
        )
        return <section key={i}><h3>{t(`${page}_${n}h`)}</h3><p>{t(`${page}_${n}b`)}</p></section>
      })}
      {foot}
    </div>
  )
}

// What's new as a timeline: "You're on v…", then one block per release, newest first (coral dot and pill, "New" tag),
// one bullet per change. Only the 3 newest show; the button under them shows the rest in place and goes away.
function News({ foot }) {
  const { t, lang } = useApp()
  const [all, setAll] = useState(false)
  useEffect(() => { markNewsSeen() }, []) // opened: the dot on More and the bell on the row go away
  const shown = all ? NEWS : NEWS.slice(0, NEWS_SHOWN)
  const hidden = NEWS.length - shown.length
  return (
    <div className="legal news">
      <p className="news-on"><i aria-hidden="true" />{t('news_on', { v: APP_VERSION })}</p>
      <ol className="news-tl">
        {shown.map((n, i) => (
          <li key={n.key} className={`news-rel${i === 0 ? ' latest' : ''}`}>
            <div className="news-head">
              <span className="news-when">
                {n.v && <span className="news-pill">v{n.v}</span>}
                <span className={n.v ? 'news-date' : 'news-date solo'}>{longDate(n.date, lang)}</span>
              </span>
              {i === 0 && <span className="news-new">{t('news_new')}</span>}
            </div>
            <ul className="news-items">{newsItems(t(n.key)).map((it, j) => <li key={j}>{it}</li>)}</ul>
          </li>
        ))}
      </ol>
      {hidden > 0 && <button type="button" className="news-more" onClick={() => setAll(true)}>{t('news_earlier', { n: hidden })}</button>}
      {foot}
    </div>
  )
}
