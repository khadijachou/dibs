// Share your month (v1.3.0): the sheet with an on-cream poster of this month's saving, the Share button (+30 XP) and
// the privacy note. Dibs 2.0 part 27a redraws the on-screen poster in the part 23 cream style (the shared PNG, drawn by
// lib/poster.js, follows the same layout). Sharing routes through App's shareMonth, which uses the same confirm step as
// a badge and grants +30 XP once a calendar month. Totals only: the poster never carries a name, address or code.
import { useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Sheet, Icon, Wordmark } from './ui.jsx'
import { ChunkyButton } from './chunky.jsx'
import { listGoals } from '../lib/goals.js'
import { monthShareStats } from '../lib/insights.js'
import { fmtNim } from '../lib/format.js'
import { useFitAmount } from '../lib/fitAmount.js'
import { goalBrand } from '../screens/Home.jsx'
import { canShareFiles } from '../lib/poster.js'

// The month name in the app's language (Intl gives lowercase in fr and es, capitalised in en, which the button wants).
export const monthName = (now, lang) => { try { return new Date(now).toLocaleDateString(lang, { month: 'long' }) } catch { return '' } }
export const monthLabel = (now, lang) => { try { return new Date(now).toLocaleDateString(lang, { month: 'long', year: 'numeric' }) } catch { return '' } }

// The brand logos of the goals that saved this month (the image never carries a name). Official logo files only; a
// letter tile for brands that ship no logo.
export function monthLogos(goals, stats) {
  return stats.goalIds
    .map((id) => goals.find((g) => g.id === id))
    .filter(Boolean)
    .map((g) => {
      const b = goalBrand(g)
      return b.logo
        ? { logo: b.logo }
        : { bg: b.tile?.bg || (b.color && b.color[0]) || '#35323f', fg: b.tile?.fg || '#ffffff', letter: b.tile?.letter || String(b.name || '?')[0] }
    })
}

// A big figure on one line, shrunk to fit its box (never wraps mid-number). Font-size set by the hook, no inline size.
function BigFit({ className, children }) {
  const ref = useRef(null)
  useFitAmount(ref, 40, 28)
  return <div ref={ref} className={className}>{children}</div>
}

// A brand logo plate (official logo), or a letter tile for a brand with no logo file.
function LogoTile({ g }) {
  if (g.logo) return <span className="sm-poster-logo"><img src={g.logo} alt="" /></span>
  return <span className="sm-poster-logo sm-poster-letter" style={{ background: g.bg, color: g.fg }}>{String(g.letter || '?').toUpperCase()}</span>
}

export default function ShareMonth({ onClose }) {
  const { t, lang, address, shareMonth } = useApp()
  const now = Date.now()
  const goals = listGoals(address)
  const stats = monthShareStats(goals, now)
  const label = monthLabel(now, lang)
  const logos = monthLogos(goals, stats)
  const [busy, setBusy] = useState(false)

  const doShare = async () => {
    if (busy) return
    setBusy(true)
    try { await shareMonth({ stats, monthLabel: label, logos }) } finally { setBusy(false); onClose() }
  }

  const max = Math.max(1, ...stats.weekly)
  // The +30 XP shows only when this phone can do a real share (navigator.canShare with the poster file). Where it cannot,
  // the share runs as a copy + X-page fallback with no completion signal and no XP, so the label is just "Share".
  const canReal = canShareFiles()

  return (
    <Sheet title={t('share_month_title')} onClose={onClose}>
      <div className="sm-poster">
        <div className="sm-poster-top">
          <img className="sm-poster-dib" src="/dib/cheer-light.svg" width="76" height="76" alt="" aria-hidden="true" />
          <div className="sm-poster-head">
            <Wordmark cream={false} className="sm-poster-wm" />
            <p className="sm-poster-title">{t('img_title')}</p>
            <span className="sm-poster-kicker">{label}</span>
          </div>
        </div>
        <BigFit className="sm-poster-amt">{fmtNim(stats.nim, lang)} <span className="sm-poster-unit">NIM</span></BigFit>
        <p className="sm-poster-sub">{t('img_saved_sub')}</p>
        <div className="sm-poster-bars" aria-hidden="true">
          {stats.weekly.map((n, i) => {
            const h = n > 0 ? Math.max(10, Math.round((n / max) * 100)) : 6
            return <i key={i} className={`sm-poster-bar${n > 0 ? '' : ' empty'}`} style={{ height: `${h}%` }} />
          })}
        </div>
        <div className="sm-poster-chips">
          {stats.weeksSaved > 0 && <span className="sm-poster-chip">{t('img_weeks', { n: stats.weeksSaved })}</span>}
          {stats.goalsCount > 0 && <span className="sm-poster-chip">{stats.goalsCount} {t(stats.goalsCount === 1 ? 'img_goals_one' : 'img_goals_other')}</span>}
          {logos.length > 0 && (
            <span className="sm-poster-chip sm-poster-logos">{logos.slice(0, 5).map((g, i) => <LogoTile key={i} g={g} />)}</span>
          )}
        </div>
        <p className="sm-poster-tag">{t('tagline')}</p>
      </div>
      <ChunkyButton variant="primary" size={56} className="sm-poster-share" disabled={busy} onClick={doShare}>
        <Icon name="share" size={18} stroke={2.4} /> {t(canReal ? 'share_month_go' : 'share_plain')}
      </ChunkyButton>
      <p className="small sm-note">{t('share_month_note')}</p>
    </Sheet>
  )
}
