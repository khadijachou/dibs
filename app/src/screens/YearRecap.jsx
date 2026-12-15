// "Your year with Dibs" (Dibs 2.0 part 23): the look-back deck, redrawn in the chunky v2 style but kept dark in both
// themes. Full-screen steps like the first-run slides: a segmented bar on top (one segment per card actually shown),
// a chunky close square, and a chunky Next. Display only, all local: the data is yearRecap() (lib/yearRecap.js), and
// the share image holds only numbers, logos, the wordmark, Dib and the tagline. Opened from the Home card, the Profile
// row, or the Lab (with a sample, preview). Dib (dark poses) rides along on cards 1 to 3; the share card shows an
// on-cream poster matching the shared PNG (lib/poster.js drawYearPoster).
import { useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo, Icon, Wordmark } from '../components/ui.jsx'
import { ChunkyButton } from '../components/chunky.jsx'
import { Medal } from '../components/Badge.jsx'
import GoalRing from '../components/GoalRing.jsx'
import { BRANDS, brandGrad } from '../lib/brands.js'
import { fmtDate, fmtNim } from '../lib/format.js'
import { yearRecap, setYearSeen } from '../lib/yearRecap.js'
import { listGoals } from '../lib/goals.js'
import { giftGoalIds, giftOf } from '../lib/gifts.js'
import { getBadges } from '../lib/badges.js'
import { useEarned } from '../lib/earned.js'
import { useFitAmount } from '../lib/fitAmount.js'
import { shareYear } from '../lib/poster.js'

const brandFor = (key) => BRANDS.find((b) => b.key === key) || { key, name: key }

// The month initials in the app's language (Intl 'narrow' gives one letter in en, fr and es), J to D.
function monthLetters(lang) {
  try { return Array.from({ length: 12 }, (_, m) => new Date(2021, m, 1).toLocaleDateString(lang, { month: 'narrow' })) }
  catch { return ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'] }
}

// A big figure on one line, shrunk to fit its box (lib/fitAmount: 44 px down to 34, or 40 to 28 on the poster card). It
// never wraps mid-number. The font-size is set by the hook, so the screen sets no size inline.
function BigFit({ className, max = 44, min = 34, children }) {
  const ref = useRef(null)
  useFitAmount(ref, max, min)
  return <div ref={ref} className={className}>{children}</div>
}

// The pill + a heading line with Dib (a dark pose) beside it, the top of cards 1 to 3.
function CardTop({ year, t, lead, pose }) {
  return (
    <>
      <span className="yr-pill">{t('yr_pill', { year })}</span>
      <div className="yr-lead-row">
        <p className="yr-lead">{lead}</p>
        <img className="yr-dib" src={`/dib/${pose}-dark.svg`} width="96" height="96" alt="" aria-hidden="true" />
      </div>
    </>
  )
}

// Card 1: what you saved. The NIM in large type, the 12 months as bars (the best one in butter), three stat tiles, the
// start date. Dib's stash pose.
function SavedCard({ recap, t, lang }) {
  const { year, saved, months, best, made, reached, runWeeks, firstGoalAt } = recap
  const letters = monthLetters(lang)
  const max = Math.max(1, ...months)
  return (
    <div className="yr-card">
      <CardTop year={year} t={t} lead={t('yr_saved')} pose="stash" />
      <BigFit className="yr-big">{fmtNim(saved, lang)} <span className="yr-unit">NIM</span></BigFit>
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
        <div className="yr-tile">
          <span className="yr-ic yr-ic-made" aria-hidden="true"><Icon name="flag" size={17} stroke={2.4} /></span>
          <b>{made}</b><span className="yr-tile-lab">{t(made === 1 ? 'yr_made_one' : 'yr_made_other')}</span>
        </div>
        <div className="yr-tile">
          <span className="yr-ic yr-ic-reached" aria-hidden="true"><Icon name="check" size={18} stroke={3} /></span>
          <b>{reached}</b><span className="yr-tile-lab">{t(reached === 1 ? 'yr_reached_one' : 'yr_reached_other')}</span>
        </div>
        <div className="yr-tile">
          <span className="yr-ic yr-ic-weeks" aria-hidden="true"><Icon name="calendar" size={17} stroke={2.4} /></span>
          <b>{runWeeks}</b><span className="yr-tile-lab">{t(runWeeks === 1 ? 'yr_run_one' : 'yr_run_other')}</span>
        </div>
      </div>
      {firstGoalAt && <p className="yr-foot">{t('yr_started', { date: fmtDate(firstGoalAt, lang) })}</p>}
    </div>
  )
}

// Card 2: the cards you got. With a card: the count, the fan, a row per card, and a gift pill. Thin year (no card yet):
// the live goal's ring, one row, and the first-deposit line. Dib's cheer pose.
function CardsCard({ recap, t, lang }) {
  const { year, cards, giftsSent, liveGoal } = recap
  const thick = cards.length > 0
  const lead = thick ? t('yr_cards_got') : t('yr_first_card')
  const fan = cards.slice(0, 5)
  const mid = (fan.length - 1) / 2
  const lg = liveGoal
  const b = lg ? brandFor(lg.brandKey) : null
  const pct = lg && lg.target ? Math.min(1, lg.saved / lg.target) : 0
  const goal = lg ? { id: `yr-live-${lg.brandKey || 'x'}`, status: 'saving', targetNim: lg.target, deposits: [] } : null
  return (
    <div className="yr-card">
      <CardTop year={year} t={t} lead={lead} pose="cheer" />
      {thick && (
        <>
          <BigFit className="yr-count">{cards.length} <span className="yr-count-w">{t(cards.length === 1 ? 'yr_card_one' : 'yr_card_other')}</span></BigFit>
          <div className="yr-fan" aria-hidden="true">
            {fan.map((c, i) => {
              const bf = brandFor(c.brandKey)
              return (
                <div key={i} className="yr-gc" style={{ background: brandGrad(c.brandKey), '--i': i - mid }}>
                  <BrandLogo brand={bf} />
                  <b className="yr-gc-val">{c.value}</b>
                </div>
              )
            })}
          </div>
          <div className="yr-rows">
            {cards.map((c, i) => {
              const bf = brandFor(c.brandKey)
              return (
                <div key={i} className="yr-row">
                  <BrandLogo brand={bf} />
                  <span className="yr-row-mid"><b>{bf.name}</b><small>{c.value}</small></span>
                  <span className="yr-row-end">{fmtDate(c.at, lang)}</span>
                </div>
              )
            })}
          </div>
          {giftsSent.length === 1
            ? <span className="yr-gift-pill">{t('yr_gift_name', { name: giftsSent[0].name })}</span>
            : giftsSent.length > 1 ? <span className="yr-gift-pill">{t('yr_gift_other', { n: giftsSent.length })}</span> : null}
        </>
      )}
      {!thick && lg && (
        <>
          <div className="yr-livering"><GoalRing goal={goal} pct={pct} size={150} stroke={14} /></div>
          <div className="yr-rows">
            <div className="yr-row">
              <BrandLogo brand={b} />
              <span className="yr-row-mid"><b>{b.name}</b><small>{lg.value}</small></span>
              <span className="yr-row-end">{t('yr_of', { saved: fmtNim(lg.saved, lang), target: fmtNim(lg.target, lang) })}</span>
            </div>
          </div>
          {lg.firstDepositAt && <p className="yr-foot">{t('yr_first_card_line', { date: fmtDate(lg.firstDepositAt, lang) })}</p>}
        </>
      )}
    </div>
  )
}

// Card 3: what your pool added (mint), then the badges earned. Dib's plan pose.
function PoolCard({ recap, t, lang }) {
  const { year, pool, badges } = recap
  return (
    <div className="yr-card">
      <CardTop year={year} t={t} lead={t('yr_pool')} pose="plan" />
      {pool != null && <BigFit className="yr-big yr-mint">+{fmtNim(pool, lang)} <span className="yr-unit">NIM</span></BigFit>}
      <p className="yr-sub">{t('yr_pool_line')}</p>
      {badges.length > 0 && (
        <>
          <p className="yr-badges-count">{badges.length} {t('yr_badges')}</p>
          <div className="yr-medals">{badges.slice(0, 8).map((id) => <Medal key={id} id={id} earned size={60} />)}</div>
        </>
      )}
    </div>
  )
}

// Card 4: the on-cream poster (the same frame as the shared PNG, lib/poster.js) and the Share button. The chips show
// only the counts that apply (no chip for a zero); the amount, chips and tagline carry no name, address or code.
function ShareCard({ recap, t, lang, onShare, busy }) {
  const { year, saved, cards, runWeeks, badges } = recap
  const firstBrand = cards.length ? brandFor(cards[0].brandKey) : null
  return (
    <div className="yr-card yr-share">
      <span className="yr-pill">{t('yr_pill', { year })}</span>
      <div className="yr-poster">
        <div className="yr-poster-top">
          <img className="yr-poster-dib" src="/dib/cheer-light.svg" width="76" height="76" alt="" aria-hidden="true" />
          <div className="yr-poster-head">
            <Wordmark cream={false} className="yr-poster-wm" />
            <p className="yr-poster-title">{t('yr_share_title', { year })}</p>
          </div>
        </div>
        <BigFit className="yr-poster-amt" max={40} min={28}>{fmtNim(saved, lang)} <span className="yr-poster-unit">NIM</span></BigFit>
        <p className="yr-poster-sub">{t('yr_share_saved')}</p>
        <div className="yr-poster-chips">
          {cards.length > 0 && (
            <span className="yr-poster-chip">
              <span className="yr-poster-chip-logo" aria-hidden="true"><BrandLogo brand={firstBrand} /></span>
              {cards.length} {t(cards.length === 1 ? 'yr_card_one' : 'yr_card_other')}
            </span>
          )}
          {runWeeks > 0 && <span className="yr-poster-chip">{runWeeks} {t(runWeeks === 1 ? 'yr_run_one' : 'yr_run_other')}</span>}
          {badges.length > 0 && <span className="yr-poster-chip">{t(badges.length === 1 ? 'yr_chip_badges_one' : 'yr_chip_badges', { n: badges.length })}</span>}
        </div>
        <p className="yr-poster-tag">{t('tagline')}</p>
      </div>
      <ChunkyButton variant="primary" size={56} className="yr-share-btn" disabled={busy} onClick={onShare}>
        <Icon name="share" size={18} stroke={2.4} /> {t('yr_share_btn')}
      </ChunkyButton>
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
        {n > 0 && !last && <ChunkyButton variant="primary" size={56} className="yr-next" onClick={() => setStep(cur + 1)}>{t('yr_next')}</ChunkyButton>}
      </div>
    </div>
  )
}
