// "Your year with Dibs" (v1.11.1 part 4b): a short, full-screen look back, shown in the window (26 Dec to 15 Jan). The
// cards are full-screen steps like the first-run slides: a segmented bar on top (one segment per card actually shown),
// an x to close, and Next. Display only, all local: the data is yearRecap() (lib/yearRecap.js), and the share image holds
// only numbers, logos and the wordmark. Opened from the Home card, the Profile row, or the Lab (with a sample, preview).
import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo } from '../components/ui.jsx'
import { Medal } from '../components/Badge.jsx'
import GoalRing from '../components/GoalRing.jsx'
import { BRANDS, brandGrad } from '../lib/brands.js'
import { fmtDate, fmtNim } from '../lib/format.js'
import { yearRecap, setYearSeen } from '../lib/yearRecap.js'
import { listGoals } from '../lib/goals.js'
import { giftGoalIds, giftOf } from '../lib/gifts.js'
import { getBadges } from '../lib/badges.js'
import { useEarned } from '../lib/earned.js'
import { drawYearPoster, shareYear } from '../lib/poster.js'

const brandFor = (key) => BRANDS.find((b) => b.key === key) || { key, name: key }

// The month initials in the app's language (Intl 'narrow' gives one letter in en, fr and es), J to D.
function monthLetters(lang) {
  try { return Array.from({ length: 12 }, (_, m) => new Date(2021, m, 1).toLocaleDateString(lang, { month: 'narrow' })) }
  catch { return ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'] }
}

// Card 1: what you saved, coral glow over ink. The NIM in large type, the 12 months as bars, three tiles, the start date.
function SavedCard({ recap, t, lang }) {
  const { year, saved, months, best, made, reached, runWeeks, firstGoalAt } = recap
  const letters = monthLetters(lang)
  const max = Math.max(1, ...months)
  return (
    <div className="yr-card">
      <span className="yr-pill">{t('yr_pill', { year })}</span>
      <p className="yr-lead">{t('yr_saved')}</p>
      <div className="yr-big">{fmtNim(saved, lang)} <span className="yr-unit">NIM</span></div>
      <div className="yr-months" aria-hidden="true">
        {months.map((n, i) => {
          const h = n > 0 ? Math.max(8, Math.round((n / max) * 100)) : 4
          return (
            <div key={i} className="yr-mcol">
              <i className={`yr-mbar${i === best ? ' best' : ''}${n > 0 ? '' : ' empty'}`} style={{ height: `${h}%` }} />
              <span>{letters[i]}</span>
            </div>
          )
        })}
      </div>
      <div className="yr-tiles">
        <div className="yr-tile"><b>{made}</b><span>{t(made === 1 ? 'yr_made_one' : 'yr_made_other')}</span></div>
        <div className="yr-tile"><b>{reached}</b><span>{t(reached === 1 ? 'yr_reached_one' : 'yr_reached_other')}</span></div>
        <div className="yr-tile"><b>{runWeeks}</b><span>{t(runWeeks === 1 ? 'yr_run_one' : 'yr_run_other')}</span></div>
      </div>
      {firstGoalAt && <p className="yr-foot">{t('yr_started', { date: fmtDate(firstGoalAt, lang) })}</p>}
    </div>
  )
}

// Card 2: the cards you got (butter glow over ink). With a card: the fan, a row per card, and a gift pill. Thin year
// (no card yet): the live goal's ring, one row, and the first-deposit line.
function CardsCard({ recap, t, lang }) {
  const { year, cards, giftsSent, liveGoal } = recap
  if (cards.length) {
    const fan = cards.slice(0, 5)
    const mid = (fan.length - 1) / 2
    return (
      <div className="yr-card">
        <span className="yr-pill">{t('yr_pill', { year })}</span>
        <p className="yr-lead">{t('yr_cards_got')}</p>
        <div className="yr-count"><b>{cards.length}</b> {t(cards.length === 1 ? 'yr_card_one' : 'yr_card_other')}</div>
        <div className="yr-fan" aria-hidden="true">
          {fan.map((c, i) => {
            const b = brandFor(c.brandKey)
            return (
              <div key={i} className="yr-gc" style={{ background: brandGrad(c.brandKey), '--i': i - mid }}>
                <BrandLogo brand={b} />
                <span className="yr-gc-name">{b.name}</span>
                <b className="yr-gc-val">{c.value}</b>
              </div>
            )
          })}
        </div>
        <div className="yr-rows">
          {cards.map((c, i) => {
            const b = brandFor(c.brandKey)
            return (
              <div key={i} className="yr-row">
                <BrandLogo brand={b} />
                <span className="yr-row-mid"><b>{b.name}</b><small>{c.value}</small></span>
                <span className="yr-row-end">{fmtDate(c.at, lang)}</span>
              </div>
            )
          })}
        </div>
        {giftsSent.length === 1
          ? <span className="yr-gift-pill">{t('yr_gift_name', { name: giftsSent[0].name })}</span>
          : giftsSent.length > 1 ? <span className="yr-gift-pill">{t('yr_gift_other', { n: giftsSent.length })}</span> : null}
      </div>
    )
  }
  // Thin year: the live goal (no card yet).
  const lg = liveGoal
  const b = lg ? brandFor(lg.brandKey) : null
  const pct = lg && lg.target ? Math.min(1, lg.saved / lg.target) : 0
  const goal = lg ? { id: `yr-live-${lg.brandKey || 'x'}`, status: 'saving', targetNim: lg.target, deposits: [] } : null
  return (
    <div className="yr-card">
      <span className="yr-pill">{t('yr_pill', { year })}</span>
      <p className="yr-lead">{t('yr_first_card')}</p>
      {lg && <div className="yr-livering"><GoalRing goal={goal} pct={pct} /></div>}
      {lg && (
        <div className="yr-rows">
          <div className="yr-row">
            <BrandLogo brand={b} />
            <span className="yr-row-mid"><b>{b.name}</b><small>{lg.value}</small></span>
            <span className="yr-row-end">{t('yr_of', { saved: fmtNim(lg.saved, lang), target: fmtNim(lg.target, lang) })}</span>
          </div>
        </div>
      )}
      {lg && lg.firstDepositAt && <p className="yr-foot">{t('yr_first_card_line', { date: fmtDate(lg.firstDepositAt, lang) })}</p>}
    </div>
  )
}

// Card 3: what your pool added (mint glow over deep green to ink), then the badges earned.
function PoolCard({ recap, t, lang }) {
  const { year, pool, badges } = recap
  return (
    <div className="yr-card">
      <span className="yr-pill">{t('yr_pill', { year })}</span>
      <p className="yr-lead">{t('yr_pool')}</p>
      {pool != null && <div className="yr-big yr-mint">+{fmtNim(pool, lang)} <span className="yr-unit">NIM</span></div>}
      <p className="yr-sub">{t('yr_pool_line')}</p>
      {badges.length > 0 && (
        <>
          <p className="yr-badges-count">{badges.length} {t('yr_badges')}</p>
          <div className="yr-medals">{badges.slice(0, 8).map((id) => <Medal key={id} id={id} earned size={64} />)}</div>
        </>
      )}
    </div>
  )
}

// Card 4: the share image and the Share button.
function ShareCard({ recap, t, lang, onShare, busy }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let live = true
    let obj = null
    drawYearPoster({ recap, t, lang }).then((b) => { if (live) { obj = URL.createObjectURL(b); setUrl(obj) } }).catch(() => { /* share still works without the preview */ })
    return () => { live = false; if (obj) URL.revokeObjectURL(obj) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="yr-card yr-share">
      <span className="yr-pill">{t('yr_pill', { year: recap.year })}</span>
      <div className="yr-share-img">{url ? <img src={url} alt="" /> : <div className="yr-share-ph" aria-hidden="true" />}</div>
      <button type="button" className="btn" disabled={busy} onClick={onShare}>{t('yr_share_btn')}</button>
      <p className="yr-share-note">{t('yr_share_note')}</p>
    </div>
  )
}

// inputs: the yearRecap() arguments, passed by the Lab (preview). Without them it builds from this device: goals, gift
// tags, the earned total and the earned badges. Closing persists dibs.yearSeen only on a real (non-preview) view.
export default function YearRecap({ inputs: labInputs = null, onClose = null }) {
  const { t, lang, address, back, toast } = useApp()
  const realEarned = useEarned(address)
  const preview = Boolean(labInputs)
  const inputs = labInputs || {
    goals: listGoals(address),
    gifts: Object.fromEntries(giftGoalIds().map((id) => [id, giftOf(id)])),
    earned: realEarned?.earned ?? null,
    badges: getBadges(),
    now: Date.now(),
  }
  const recap = yearRecap(inputs)
  const { year, cardsShown } = recap
  const n = cardsShown.length
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const cur = Math.min(step, Math.max(0, n - 1))
  const key = cardsShown[cur]
  const last = cur >= n - 1
  const close = () => { if (preview) onClose?.(); else { setYearSeen(year); back() } }
  const doShare = async () => { if (busy) return; setBusy(true); try { await shareYear({ recap, t, lang, toast }) } finally { setBusy(false) } }

  return (
    <div className={`yr yr-bg-${key || 'saved'}`}>
      <div className="yr-head">
        <div className="yr-segs" aria-hidden="true">{cardsShown.map((_, i) => <i key={i} className={i <= cur ? 'on' : ''} />)}</div>
        <button type="button" className="yr-x" aria-label={t('ob_close')} onClick={close}>×</button>
      </div>
      <main className="yr-stage">
        {!n && <div className="yr-card"><span className="yr-pill">{t('yr_pill', { year })}</span><p className="yr-lead">{t('yr_entry_sub')}</p></div>}
        {key === 'saved' && <SavedCard recap={recap} t={t} lang={lang} />}
        {key === 'cards' && <CardsCard recap={recap} t={t} lang={lang} />}
        {key === 'pool' && <PoolCard recap={recap} t={t} lang={lang} />}
        {key === 'share' && <ShareCard recap={recap} t={t} lang={lang} onShare={doShare} busy={busy} />}
      </main>
      <div className="yr-bottom">
        {n > 0 && !last && <button type="button" className="btn" onClick={() => setStep(cur + 1)}>{t('yr_next')}</button>}
      </div>
    </div>
  )
}
