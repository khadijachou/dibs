import { CardIssue, CardIssueCompact } from '../components/CardIssue.jsx'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { detailText, itemLabel, keepTail } from '../lib/itemName.js'
import { BrandLogo, Header, Icon, Sheet, useFiat } from '../components/ui.jsx'
import { Dib } from '../components/Dib.jsx'
import HowPath from '../components/HowPath.jsx'
import { popularPicks, launchSeed } from '../lib/popularPicks.js'
import { JoinBoardsSheet } from '../components/FriendsParts.jsx'
import { boardsGoalOfferDue, markBoardsGoalShown, hideBoardsGoalOffer, setBoardsAskNever, BOARDS_EVENT } from '../lib/boards.js'
import { fmtFiatValue } from '../lib/fiatValue.js'
import { listGoals, progress, savedNim, isSavingGoal, stakerFlag, getGoal, payLockFor } from '../lib/goals.js'
import { soonestOrder } from '../lib/orders.js'
import { firstStartNim, lowWallet, notStarted } from '../lib/firstStart.js'
import { takeFdBack, pruneFdBack } from '../lib/fdBack.js'
import { giftOf } from '../lib/gifts.js'
import { OccasionPill } from '../components/OccasionArt.jsx'
import { BRANDS, catalogBrands, brandOf } from '../lib/brands.js'
import { findItem } from '../lib/catalog.js'
import { planOf } from '../lib/pace.js'
import { fmtDate, fmtEarned, fmtNim } from '../lib/format.js'
import { useCountUp } from '../lib/useCountUp.js'
import { useEarned } from '../lib/earned.js'
import { insights } from '../lib/insights.js'
import { writeSnap } from '../lib/homeSnap.js'
import { earnedAtLaunch, launchGrowth, steps, useEarnLog } from '../lib/earnLog.js'
import { showEarned } from '../lib/greeting.js'
import { labSample } from '../lib/labSample.js'
import { getName } from '../lib/name.js'
import { useGoalMilestone } from '../components/Milestone.jsx'
import { GoalDotLabel, GoalStatus, goalPace } from '../components/GoalStatus.jsx'
import { ChunkyCard, ChunkyButton, Chip, MilestonePath, DibSays } from '../components/chunky.jsx'
import { DibSaysMoment, useHomeMoment } from '../components/DibMoment.jsx'
import { takePathCrossings, momentsQueued } from '../lib/dibMoments.js'
import { takeWelcomeBack } from '../lib/welcomeBack.js'
import { takeHolidayLine } from '../lib/holidayState.js'
import { recapWindow } from '../lib/yearRecap.js'
import { playTick } from '../lib/sound.js'

const reducedMotion = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }
import { dibLine } from '../lib/dibLine.js'
import HomeWeek from '../components/HomeWeek.jsx'
import { addCaptionKey } from '../lib/addCaption.js'
import { StatsCard } from '../components/StatsConsent.jsx'
import GoalRing from '../components/GoalRing.jsx'
import Num from '../components/Num.jsx'
import PromoBanner, { pickSlides } from '../components/PromoBanner.jsx'
import FriendsCard from '../components/FriendsCard.jsx'
import { YearHomeCard } from '../components/YearEntry.jsx'
import BrandSheet from '../components/BrandSheet.jsx'
import HolidaySnow from '../components/HolidaySnow.jsx'
import { useReady } from '../components/ReadyState.jsx'
import { QuestStrip } from '../components/QuestCard.jsx'
import { chainReleaseAt } from '../components/ReleaseClock.jsx'
import { PoolSwitchBanner, useSwitchGate } from '../components/SwitchPool.jsx'
import { getStaker, isDemo } from '../lib/nimiq.js'
import { OPEN_IN_NIMIQ_PAY } from '../lib/config.js'
import { stageOf } from '../lib/unlockStage.js'
import { rankGoals, noteLeftFor, peekLeftFor, clearLeftFor } from '../lib/goalOrder.js'

// Outside Nimiq Pay (a normal browser, demo mode): Dibs really runs inside Nimiq Pay, so offer a one-tap button that
// opens it there (lib/config.js, the production address), and under it a quiet line pointing a phone without Nimiq Pay
// to the stores. Inside Nimiq Pay isDemo() is false, so nothing shows. The demo stays usable below it.
// compact: the same one button and sub line with no extra bottom margin, so it sits between the hub cards on the natural
// screen gap (Home with goals, under the goal cards).
function OpenInNimiqPay({ compact = false }) {
  const { t } = useApp()
  if (!isDemo()) return null
  return (
    <div className="np-open" style={compact ? undefined : { marginBottom: 16 }}>
      <a className="chunk-btn chunk-btn-primary s56" style={{ textDecoration: 'none' }} href={OPEN_IN_NIMIQ_PAY}>{t('open_in_np')}</a>
      <p className="small" style={{ textAlign: 'center', marginTop: 8 }}>{t('open_in_np_sub')}</p>
    </div>
  )
}

// Dib's line at the top of the hub (Dibs 2.0 part 4b): the mascot on the left, a bubble on the right. The subject is the
// goal shown in the carousel right now, so it changes on a swipe or a chip tap. The percent is highlighted in coral; the
// line is always an invite or a cheer, never a scold (lib/dibLine.js picks the key). Voice arrives in 4c (data-voice).
// Wrap the {pct} number (and its unit, nbsp + % in fr) in <b> so chunky.css paints it coral. A sentinel stands in for
// {pct} so the split survives the fr no-break space before %.
function pctText(t, key, vars, pct) {
  const parts = t(key, { ...vars, pct: '[[PCT]]' }).split('[[PCT]]')
  const afterRaw = parts[1] ?? ''
  const m = afterRaw.match(/^(\s*%)([\s\S]*)$/)
  return <>{parts[0]}<b>{pct}{m ? m[1] : '%'}</b>{m ? m[2] : afterRaw}</>
}

// Dib's holiday greeting (2.1.12): the hat mascot and the day's line, no voice. The new-year line opens the Year recap
// when the recap window is open. layout 'side' on Home with goals, 'above' on the empty Home.
function HolidayDibLine({ token, name, t, go, layout, size, className }) {
  const key = token === 'xmas'
    ? (name ? 'hol_dib_xmas' : 'hol_dib_xmas_noname')
    : (name ? 'hol_dib_ny' : 'hol_dib_ny_noname')
  const text = t(key, { name })
  const art = layout === 'above'
    ? <span className="he-dib-wrap"><Dib pose="mascot-hat" size={size} /><span className="he-dib-shadow" aria-hidden="true" /></span>
    : <Dib pose="mascot-hat" size={size} />
  const node = <DibSays className={className} layout={layout} size={size} text={text} art={art} />
  const canRecap = token === 'ny' && recapWindow(new Date()).on
  if (!canRecap) return node
  return <button type="button" className="home-dib-holtap" aria-label={text} onClick={() => go('yearRecap')}>{node}</button>
}

function DibLine({ goal }) {
  const { t, go, address, balance } = useApp()
  const name = getName()
  const info = dibLine(goal, name)
  // The moment reaction is taken from the queue the event screens filled, for whatever goal is on the carousel (4c).
  const { moment, reduced } = useHomeMoment()
  // Holiday line (2.1.12): on its dates it takes the welcome-back slot (the hat mascot, no voice; the new-year line opens
  // the Year recap when available). A queued moment still wins, so it is only taken when none is queued, and it yields to
  // a live moment below. It reverts to the normal line after 4 s, like welcome back.
  const [holTok] = useState(() => (momentsQueued() ? null : takeHolidayLine()))
  const [hol, setHol] = useState(() => Boolean(holTok))
  useEffect(() => { if (!hol) return undefined; const id = setTimeout(() => setHol(false), 4000); return () => clearTimeout(id) }, [hol])
  // Coming back (2.1.16): a goal that never got its first NIM, seen 1+ day after the last visit, gets fd_dib_back in the
  // welcome-back slot (wave, no voice; tappable, opens Add). Decided once at mount for the carousel's first goal, shown at
  // most once per goal per 7 days (lib/fdBack.js). The holiday line and a queued moment still win.
  const [fdb, setFdb] = useState(() => !holTok && !momentsQueued() && takeFdBack(goal, Date.now()))
  useEffect(() => { if (!fdb) return undefined; const id = setTimeout(() => setFdb(false), 4000); return () => clearTimeout(id) }, [fdb])
  // Welcome back (13b): the first Dib line this session when the last visit was 3+ days ago, unless a moment is queued
  // (the moment wins) or the holiday line already owns the slot. Wave pose, no voice; it returns to the normal line after 4 s.
  const [wb, setWb] = useState(() => !holTok && takeWelcomeBack() && !momentsQueued())
  useEffect(() => { if (!wb) return undefined; const id = setTimeout(() => setWb(false), 4000); return () => clearTimeout(id) }, [wb])
  if (!info) return null
  if (hol && !moment) return <HolidayDibLine token={holTok} name={name} t={t} go={go} layout="side" size={64} className="home-dib home-dib-hol" />
  const brand = goalBrand(goal).name
  const curZero = notStarted(goal, savedNim(goal))
  // Coming-back wins over the plain welcome back when the goal is at 0 NIM (its percent line would just say "0% there").
  const showFd = !moment && curZero && (fdb || wb)
  const showWb = wb && !moment && !showFd
  let text
  if (showFd) {
    text = t('fd_dib_back', { brand })
  } else if (showWb) {
    text = pctText(t, 'home_dib_back', { brand }, Math.round(progress(goal) * 100))
  } else if (info.pct != null) {
    text = pctText(t, info.key, { brand, name }, info.pct)
  } else {
    text = t(info.key, { brand })
  }
  const slot = showFd || showWb
  const pose = showFd || showWb ? 'wave' : info.key === 'home_dib_ready' ? 'cheer' : info.key === 'home_dib_start' ? 'wave' : 'point'
  const node = <DibSaysMoment moment={slot ? null : moment} reduced={reduced} base={{ text, pose, voice: slot ? null : info.key }} />
  if (showFd) {
    const plan = planOf(goal)
    const weekly = Math.max(1, Math.min(plan.remaining, plan.pace.amount || plan.weekly))
    const first = firstStartNim(balance, stakerFlag.get(address), weekly)
    return <button type="button" className="fd-dibtap" aria-label={text} onClick={() => go('goal', { goalId: goal.id, mode: 'add', amount: first })}>{node}</button>
  }
  return node
}

// A bubble line with a {hl}...{/hl} coral-highlighted span (the "call dibs" words). t() has already put {name} in;
// we split on the markers and wrap the middle in <b>, which chunky.css paints coral. No markers: the plain string.
function hlParts(s) {
  const open = s.indexOf('{hl}')
  const close = s.indexOf('{/hl}')
  if (open < 0 || close < 0 || close < open) return s
  return <>{s.slice(0, open)}<b>{s.slice(open + 4, close)}</b>{s.slice(close + 5)}</>
}

// The empty Home's hello: Dib waving with a bubble above him (a DibSays layout="above"; the component already emits the
// chunk-says-above class, so this is CSS only, no component change). No voice here.
function HomeHello() {
  const { t, go } = useApp()
  const name = getName()
  // Holiday line (2.1.12): on its dates the empty Home opens with the hat mascot greeting, then the usual hello after 4 s.
  const [holTok] = useState(() => (momentsQueued() ? null : takeHolidayLine()))
  const [hol, setHol] = useState(() => Boolean(holTok))
  useEffect(() => { if (!hol) return undefined; const id = setTimeout(() => setHol(false), 4000); return () => clearTimeout(id) }, [hol])
  // Welcome back (13b): on the empty Home, Dib's first line this session is a plain welcome back after 3+ days away,
  // unless a moment is queued or the holiday line owns the slot. Dib already waves here; it reverts to the usual hello after 4 s.
  const [wb, setWb] = useState(() => !holTok && takeWelcomeBack() && !momentsQueued())
  useEffect(() => { if (!wb) return undefined; const id = setTimeout(() => setWb(false), 4000); return () => clearTimeout(id) }, [wb])
  if (hol) return <HolidayDibLine token={holTok} name={name} t={t} go={go} layout="above" size={170} className="home-empty-dib home-dib-hol" />
  const text = wb ? t('home_dib_back_nogoal') : hlParts(name ? t('home_empty_hi', { name }) : t('home_empty_hi_noname'))
  const art = (
    <span className="he-dib-wrap">
      <Dib pose="wave" size={170} />
      <span className="he-dib-shadow" aria-hidden="true" />
    </span>
  )
  return <DibSays className="home-empty-dib" layout="above" size={170} text={text} art={art} />
}

// Brand of a goal: stored on the goal (v2.2), or derived from its catalogue item.
// The goal's brand from what the goal saved (brandKey), so it keeps its logo even when its card has left the catalogue.
export function goalBrand(goal) {
  const known = goal.brandKey ? BRANDS.find((b) => b.key === goal.brandKey) : null
  // A known brand always shows its current logo (goals saved the logo path when created: old Flightgift goals saved
  // flightgift.jpg); the saved path only serves brands no longer in BRANDS.
  if (known || goal.logo) return { ...(known || {}), key: goal.brandKey, name: goal.brandName || known?.name, logo: known?.logo || goal.logo || null }
  return brandOf(findItem(goal.itemId)) || { name: goal.itemName }
}

// Resume checkout (2.2.1, option A): a live mm:ss countdown for a stored order's price lock. Returns 0 (hidden) with no
// expiry. Mirrors the Redeem countdown, display only.
function useCountdown(expiresAt) {
  const [left, setLeft] = useState(() => (expiresAt ? Math.max(0, Math.round((Date.parse(expiresAt) - Date.now()) / 1000)) : 0))
  useEffect(() => {
    if (!expiresAt) { setLeft(0); return undefined }
    const tick = () => setLeft(Math.max(0, Math.round((Date.parse(expiresAt) - Date.now()) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [expiresAt])
  return left
}

// One row above the goals for the locked price that expires first, shown only when no pay lock owns that goal (the
// unknown-outcome flow owns a locked goal). The whole row opens Redeem, which restores the same order and countdown.
// It disappears at expiry (live tick) or once paid (the stored order is cleared). Shown on the hub and the empty Home.
function ResumeRow() {
  const { t, address, go } = useApp()
  const found = soonestOrder(Date.now(), { hasPayLock: payLockFor, itemIdOf: (id) => getGoal(address, id)?.itemId })
  const goal = found ? getGoal(address, found.goalId) : null
  const left = useCountdown(found?.order?.expiresAt)
  if (!found || !goal || left <= 0) return null
  const brand = goalBrand(goal)
  const name = (goal.brandName || brand.name || '').replace(/ gift card$/i, '')
  const value = detailText(t, goal, { short: true })
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  return (
    <button type="button" className="rc-row" onClick={() => go('redeem', { goalId: goal.id })}>
      <span className="rc-logo"><BrandLogo brand={brand} /></span>
      <span className="rc-tx"><b>{t('rc_row', { brand: name, value })}</b><small><Icon name="info" size={12} stroke={2.6} /> {t('rc_row_sub', { time: mm })}</small></span>
      <span className="rc-chev" aria-hidden="true"><Icon name="chevron" size={18} /></span>
    </button>
  )
}

export default function Home() {
  const { address } = useApp()
  const goals = labSample()?.goals ?? listGoals(address)
  return goals.length === 0 ? <Welcome /> : <Hub goals={goals} />
}

// v1.10 "Your rewards": a quiet mint row under the goal cards, above the weekly recap. Opens the Rewards page. Shown
// only on a launch where the total grew since the previous launch (launchGrowth, 0.01 NIM or more, same threshold as
// showEarned); it stays while the app is open and is gone next launch unless the total grew again. Hidden during a pool
// switch, on a first visit, on hold, or when earned is unknown. No count, no pressure.
function HomeRewardLine({ earned, switching }) {
  const { t, lang, address, go } = useApp()
  const sample = labSample()
  useEarnLog(address) // subscribe: re-render once this launch's visit is noted, so earnedAtLaunch is read fresh
  // Real wallet: this launch's earned minus the figure noted before this launch wrote its note. The Lab sample has no
  // launch capture, so it reads its sample log's last step instead (so the Lab Home sample keeps showing the line).
  const delta = sample
    ? (steps(sample.log?.points || []).at(-1)?.nim ?? 0)
    : launchGrowth(earned?.earned, earnedAtLaunch(address))
  if (switching || earned?.earned == null || earned?.gap != null || earned?.state === 'first' || !showEarned(delta)) return null
  return (
    <button type="button" className="po-home" onClick={() => go('poolRewards')}>
      <span className="po-home-ic" aria-hidden="true"><Icon name="sparkle" size={18} /></span>
      <span className="po-home-tx">{t('po_away', { nim: fmtEarned(delta, lang) })}</span>
      <span className="chev" aria-hidden="true">›</span>
    </button>
  )
}

// Empty Home, no goal yet (Dibs 2.0 part 5): Dib's hello, the pick-a-goal button, the usual banners, Popular picks,
// the promo carousel, How Dibs works as a path, then the trust lines. The promo pick is owned here (pickSlides) and
// shared with Popular picks, so the two rows do not show the same brand.
function Welcome() {
  const { t, go, address } = useApp()
  const [sheet, setSheet] = useState(null) // brand key whose sheet is open (a pick tile or a promo slide)
  const brands = catalogBrands()
  const sheetBrand = sheet ? brands.find((b) => b.key === sheet) : null
  // Promo slides, picked once per mount; Popular picks reads the keys so it can prefer brands not in the carousel.
  const slides = useMemo(() => pickSlides(brands), [brands.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const promoKeys = slides.map((b) => b.key)
  const picks = useMemo(() => popularPicks(brands, promoKeys, launchSeed()),
    [brands.map((b) => b.key).join(','), promoKeys.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  const openBrand = () => go('catalog')
  return (
    <>
      <Header />
      <main className="screen home-empty">
        <HolidaySnow />
        <HomeHello />
        <div className="he-cta">
          <ChunkyButton variant="primary" size={56} onClick={openBrand}>{t('home_empty_cta')}</ChunkyButton>
          <p className="he-cta-sub">{t('welcome_cta_all_sub')}</p>
        </div>
        {/* Switch pool (v1.9): a phone with no goals still sees the moving / ready / finish-setting-up card. */}
        <PoolSwitchBanner address={address} />
        {/* Resume checkout (2.2.1): an instant buy's locked price waiting to be paid, even with no saving goals. */}
        <ResumeRow />
        <OpenInNimiqPay />
        <StatsCard />
        {/* Popular picks: one brand per category, region-aware, not already in the promo carousel. */}
        {picks.length > 0 && (
          <section className="he-picks">
            <h3 className="he-sec-h">{t('home_empty_picks')}</h3>
            <div className="he-picks-grid">
              {picks.map((b) => (
                <ChunkyCard as="button" key={b.key} className="he-pick" onClick={() => setSheet(b.key)}>
                  <span className="he-pick-logo" aria-hidden="true"><BrandLogo brand={b} /></span>
                  <span className="he-pick-name">{b.name}</span>
                </ChunkyCard>
              ))}
            </div>
          </section>
        )}
        <PromoBanner slides={slides} onOpen={setSheet} />
        {/* How Dibs works, as a path; this screen only. HowSteps stays for the first-run pop-up. */}
        <HowPath onStart={openBrand} />
        {/* Trust: each line in a small card with a mint tick. */}
        <div className="he-trust">
          {[t('welcome_trust1'), t('welcome_trust2')].map((line) => (
            <div className="he-trust-card" key={line}>
              <span className="he-trust-tick" aria-hidden="true"><Icon name="check" size={15} stroke={3} /></span>
              <p>{line}</p>
            </div>
          ))}
        </div>
      </main>
      {sheetBrand && <BrandSheet brand={sheetBrand} onClose={() => setSheet(null)} onPick={(region, itemId) => { setSheet(null); go('plan', { brandKey: sheetBrand.key, region, itemId }) }} onInstant={(region, itemId) => { setSheet(null); go('redeem', { instant: true, brandKey: sheetBrand.key, region, itemId }) }} />}
    </>
  )
}

// The one-time leaderboards offer (v1.9.0), a quiet card under the goal cards after the first goal is reached. Armed by
// a session deposit that takes a goal to 100 % for the first time on this device (lib/boards.js). Shown only when
// Friends is configured, the phone is on no board and never is not set; counts as asked the moment it first shows.
function BoardsOfferCard() {
  const { t } = useApp()
  const [due, setDue] = useState(() => boardsGoalOfferDue())
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const on = () => setDue(boardsGoalOfferDue())
    window.addEventListener(BOARDS_EVENT, on)
    window.addEventListener('dibs:friends', on)
    return () => { window.removeEventListener(BOARDS_EVENT, on); window.removeEventListener('dibs:friends', on) }
  }, [])
  useEffect(() => { if (due) markBoardsGoalShown() }, [due])
  if (!due) return null
  return (
    <>
      <section className="card bj-offer">
        <div className="bj-offer-head"><span className="bj-offer-ic" aria-hidden="true"><Icon name="chart" size={20} /></span><b>{t('bj_offer_title')}</b></div>
        <p className="small">{t('bj_offer_body')}</p>
        <div className="brd-card-btns">
          <button type="button" className="btn" onClick={() => setOpen(true)}>{t('bj_join')}</button>
          <button type="button" className="btn ghost" onClick={() => hideBoardsGoalOffer()}>{t('bj_not_now')}</button>
        </div>
        <button type="button" className="bj-never" onClick={() => setBoardsAskNever()}>{t('bj_never')}</button>
      </section>
      {open && <JoinBoardsSheet fromOffer onClose={() => setOpen(false)} />}
    </>
  )
}

// Returning user (Dibs 2.0 part 4b): Dib's line, the goal chips, the goal carousel, then the hub cards and New goal.
function Hub({ goals }) {
  const { t, address, go, balance } = useApp()
  const realEarned = useEarned(address)
  const earned = labSample()?.earned ?? realEarned
  const switching = useSwitchGate(address).paused // "Moving pools" status on the goal cards, incl. recovery
  // Instant Home (13b): save a display snapshot (balance, fiat rate, earned, weeks) whenever Home has fresh data, so the
  // next same-day launch paints at once (lib/homeSnap.js). Only a full, finite set is written; the Lab sample never is.
  const fiat = useFiat()
  useEffect(() => {
    if (labSample()) return
    const e = earned?.earned
    if (balance == null || !Number.isFinite(fiat?.rate) || !Number.isFinite(e)) return
    writeSnap({ balance, fiatRate: fiat.rate, earned: e, weeks: insights(listGoals(address), Date.now()).weeksSaved, at: Date.now() })
  }, [balance, fiat?.rate, earned?.earned, address])
  // First deposit (2.1.16): keep the coming-back store to goals that still exist on this device.
  useEffect(() => { pruneFdBack(goals.map((g) => g.id)) }, [goals.map((g) => g.id).join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  const isPast = (g) => g.status === 'redeemed' || g.status === 'withdrawn'
  const live = goals.filter((g) => isSavingGoal(g) && !isPast(g)) // instant-buy records never show as a Home goal
  const [sheet, setSheet] = useState(null) // brand key whose sheet is open (promo banner)
  const sheetBrand = sheet ? catalogBrands().find((b) => b.key === sheet) : null
  return (
    <>
      <Header />
      <main className="screen">
        <HolidaySnow />
        <h2 className="sr-only">{t('home_title')}</h2>
        {/* Switch pool (v1.9): the moving / ready / recovering card sits above the active goals (step 2 is offered here too). */}
        <PoolSwitchBanner address={address} />
        {/* Resume checkout (2.2.1): a locked price waiting to be paid, above the goals. */}
        <ResumeRow />
        {/* Dib's line, the goal chips and the goal carousel, one block that keeps the Dib subject in step with the card. */}
        {live.length > 0 && <Goals goals={live} earned={earned} switching={switching} />}
        {/* Usage stats: asked once to users who finished onboarding before the consent step. */}
        <StatsCard />
        <HomeRewardLine earned={earned} switching={switching} />
        <BoardsOfferCard />
        {/* v1.11.1: "Your year with Dibs", in the recap window, until it has been seen. */}
        <YearHomeCard />
        {/* Dibs 2.0 part 3c: the Friends card, shown once to a phone that finished onboarding with Friends off and a goal. */}
        <FriendsCard goals={goals} />
        {/* v1.9.4: the one-tap open button, demo mode only; now a chunky primary. Keeps its place above the weekly card. */}
        <OpenInNimiqPay compact />
        {/* Dibs 2.0 part 4b: the weekly card (replaces LAST WEEK), the quests strip, then the promo carousel. */}
        <HomeWeek goals={goals} />
        <QuestStrip onOpen={() => go('profile', { section: 'quests', sectionAt: Date.now() })} />
        <PromoBanner onOpen={setSheet} />
        {/* New goal: a full-width dashed chunky button (replaces the gradient New goal / Browse card). */}
        <ChunkyButton variant="dashed" size={56} className="home-newgoal" onClick={() => go('catalog')}>+ {t('home_new2')}</ChunkyButton>
      </main>
      {sheetBrand && <BrandSheet brand={sheetBrand} onClose={() => setSheet(null)} onPick={(region, itemId) => { setSheet(null); go('plan', { brandKey: sheetBrand.key, region, itemId }) }} onInstant={(region, itemId) => { setSheet(null); go('redeem', { instant: true, brandKey: sheetBrand.key, region, itemId }) }} />}
    </>
  )
}

// The goals block: Dib's line, the chips and the swipe carousel of goal cards. Works for one goal or many; the chips and
// the Dib subject stay in step with the card on screen.
// v1.2.3: the cards come in the order that needs the user (rankGoals), computed once when Home opens and final at first
// paint. It never re-ranks while the user stays here: no card moves when a timer ends, a price moves or a deposit lands.
// An unlocking goal's release is read from its own unlock steps (rankGoals -> dueLocally), so there is no chain read to
// land late and reorder under the user's finger. Display only: the stored list is never reordered. We freeze the order
// as a list of ids and render fresh goal objects by id, so the cards stay live.
function Goals({ goals, earned, switching = false }) {
  const { t, go } = useApp()
  const nowRef = useRef(Date.now()) // the clock the order is read with, captured once when Home opens
  // The frozen order, as ids, computed once and never set again.
  const orderIds = useRef(null)
  if (!orderIds.current) orderIds.current = rankGoals(goals, { now: nowRef.current }).map((g) => g.id)
  // The goal the user left Home for (rule 2): open on it wherever it ranks. Peeked here (no clear, so StrictMode's
  // double render is safe), used for the starting card, then cleared once in an effect below.
  const [i, setI] = useState(() => {
    const id = peekLeftFor()
    const idx = id ? orderIds.current.indexOf(id) : -1
    return idx >= 0 ? idx : 0
  })
  useEffect(() => { clearLeftFor() }, []) // the note is used once, then cleared
  const cards = orderIds.current.map((id) => goals.find((g) => g.id === id)).filter(Boolean)
  const ref = useRef(null)
  const tabsRef = useRef(null)
  const cur = Math.min(i, cards.length - 1)
  const pick = (k) => {
    const el = ref.current
    const card = el?.children[k]
    if (card) el.scrollTo({ left: card.offsetLeft - el.offsetLeft - 20, behavior: 'smooth' })
    setI(k)
  }
  const indexOf = (el) => Math.max(0, Math.min(cards.length - 1, Math.round(el.scrollLeft / (el.children[0].offsetWidth + 12))))
  // v1.0.10: each card keeps its natural height (no stretch to the tallest), and the row takes the height of the card
  // on screen, so the cards below move up under a short card. Set only once a swipe has settled (no finger down,
  // no scroll for 150 ms); the 200 ms ease is in CSS. Display only.
  const [h, setH] = useState(null)
  const touching = useRef(false)
  const settle = useRef(0)
  const fit = () => {
    const el = ref.current
    if (!el || !el.children.length || touching.current) return
    const card = el.children[indexOf(el)]
    const cs = getComputedStyle(el)
    setH(Math.ceil(card.offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)))
  }
  const later = () => { clearTimeout(settle.current); settle.current = setTimeout(fit, 150) }
  useLayoutEffect(fit, [cards.length]) // eslint-disable-line react-hooks/exhaustive-deps
  // Open on the front card without the smooth-scroll animation and without a visible jump after first paint (rule 3):
  // position the row and the chips straight to the current card before paint, once when Home opens.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !el.children.length) return
    const k = Math.min(i, el.children.length - 1)
    const card = el.children[k]
    if (card) el.scrollLeft = Math.max(0, card.offsetLeft - el.offsetLeft - 20)
    const tabs = tabsRef.current
    const tab = tabs?.children[k]
    if (tabs && tab) tabs.scrollLeft = Math.max(0, tab.offsetLeft - tabs.offsetLeft - 20)
  }, [orderIds.current]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // A card that changes height while on screen (count-ups, price checks, a goal changing state) refits the row.
    const el = ref.current
    if (!el || typeof ResizeObserver !== 'function') return undefined
    const ro = new ResizeObserver(later)
    for (const c of el.children) ro.observe(c)
    return () => { ro.disconnect(); clearTimeout(settle.current) }
  }, [cards.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    const el = ref.current
    if (!el || !el.children.length) return
    const k = indexOf(el)
    if (k !== i) setI(k)
    later()
  }
  const down = () => { touching.current = true; clearTimeout(settle.current) }
  const up = () => { touching.current = false; later() }
  return (
    <>
      <DibLine goal={cards[cur]} />
      {/* One chip per goal (logo, face value, percent); the selected one is the card on screen, so a tap scrolls to it.
          A square sparkle chip, right aligned, opens the catalogue like New goal. More than 3 goals: the row scrolls. */}
      <div className="gchips" ref={tabsRef}>
        {cards.map((g, k) => (
          <Chip key={g.id} selected={k === i} className="gchip"
            brand={goalBrand(g)} label={detailText(t, g, { short: true })} value={`${Math.round(progress(g) * 100)}%`}
            onClick={() => pick(k)} />
        ))}
        <button type="button" className="chunk-chip gchip-new" aria-label={t('home_new2')} onClick={() => go('catalog')}>
          <Icon name="sparkle" size={22} />
        </button>
      </div>
      <div className={`gwallet${cards.length === 1 ? ' one' : ''}`} ref={ref} onScroll={onScroll} onTouchStart={down} onTouchEnd={up} onTouchCancel={up} style={h ? { height: h } : undefined}>
        {/* onClickCapture: a card button leaves Home for that goal, so Home opens on it on the way back (rule 2). */}
        {cards.map((g) => <div className="gw-card" key={g.id} onClickCapture={() => noteLeftFor(g.id)}><GoalHero goal={g} earned={earned} switching={switching} /></div>)}
      </div>
    </>
  )
}

// earned: stakeSummary() (same figures as Stake and the goal screen), null while unknown. The chip shows this goal's share.
function GoalHero({ goal, earned, switching = false }) {
  const { t, lang, go, address, balance } = useApp()
  const milestone = useGoalMilestone(goal)
  const p = planOf(goal)
  const pct = progress(goal)
  const brand = goalBrand(goal)
  // Milestone pop (4c): which path nodes this goal crossed since Home last showed it, read once per mount. The node
  // scales and bursts sparkles (chunky.css), once per threshold per goal. Reduced motion records the percent but never
  // pops: the node just shows done. Display only.
  const [pop, setPop] = useState([])
  const [issueOpen, setIssueOpen] = useState(false) // the compact card-issue strip's sheet (full CardIssue inside)
  useEffect(() => {
    if (reducedMotion()) { takePathCrossings(goal.id, pct * 100); return undefined }
    const crossed = takePathCrossings(goal.id, pct * 100)
    if (!crossed.length) return undefined
    setPop(crossed)
    const id = setTimeout(() => setPop([]), 700)
    return () => clearTimeout(id)
  }, [goal.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const next = Math.max(1, Math.min(p.remaining, p.pace.amount || p.weekly))
  const cap = addCaptionKey(p, next) // the Add button's caption (display only)
  const savedShown = useCountUp(p.saved)
  const remainingShown = useCountUp(p.remaining)
  const fiat = useFiat() // the Currency choice value, same path as the header pill; null without a live rate
  const rs = useReady(goal) // ready goals: does the saved NIM still cover the card at today's price (display only)
  const due = useReleaseDue(goal)
  const details = () => go('goal', { goalId: goal.id, mode: 'details' })
  const withdraw = goal.unlockMode === 'withdraw'
  // v1.1.12: the main button says the next step. Each one opens a screen the old path opened (Details or Savings'
  // unlock button); nothing here sends anything.
  const saving = goal.status === 'saving'
  // First deposit (2.1.16): a saving goal with nothing saved. The button becomes "Add your first NIM" with the small
  // start; a wallet that cannot open a stake shows the low-wallet strip instead of a button (no pressure, no red).
  const zero = notStarted(goal, p.saved)
  const hasStk = stakerFlag.get(address)
  const low = zero && lowWallet(balance, hasStk)
  const first = zero ? firstStartNim(balance, hasStk, next) : null
  // 100 % reached: Start unlock keeps Details beside it only while its label stays on one line (fr at 360 px wraps:
  // Details then hides, as the spec allows). Checked before paint and when the card's width changes. Display only.
  const acts = useRef(null)
  const startLabel = saving && pct >= 1 ? t('home_start_unlock') : null
  useLayoutEffect(() => {
    const el = acts.current
    if (!el) return undefined
    const check = () => {
      // Measure with Details present (solo removed): the chunky buttons keep their labels on one line (white-space
      // nowrap), so Start unlock overflowing its shared width is the signal that it needs the row to itself.
      el.classList.remove('solo')
      if (!startLabel) return
      const btn = el.firstElementChild
      el.classList.toggle('solo', btn.scrollWidth > btn.clientWidth + 1)
    }
    check()
    if (typeof ResizeObserver !== 'function') return undefined
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [startLabel])
  const main = low
    ? null
    : zero
    ? <AddButton label={t('fd_add_first')} caption={t('fd_cap_first', { amount: fmtNim(first, lang) })} onClick={() => go('goal', { goalId: goal.id, mode: 'add', amount: first })} />
    : saving && pct < 1
    ? <AddButton label={t('goal_add', { nim: fmtNim(next, lang) })} caption={cap ? t(cap) : null} onClick={() => go('goal', { goalId: goal.id, mode: 'add', amount: next })} />
    : saving
      ? <ChunkyButton variant="primary" onClick={() => go('unlock', { goalId: goal.id })}>{t('home_start_unlock')}</ChunkyButton>
      : goal.status === 'unlocking' && due
        ? <ChunkyButton variant="primary" onClick={() => go('unlock', { goalId: goal.id, mode: withdraw ? 'withdraw' : undefined })}>{t('home_finish_unlock')}</ChunkyButton>
        : goal.status === 'unlocking'
          ? <ChunkyButton variant="secondary" onClick={details}>{t('home_details')}</ChunkyButton>
          : goal.status === 'ready'
            ? <ChunkyButton variant="primary" onClick={details}>{t('card_get')}</ChunkyButton>
            : <ChunkyButton variant="secondary" onClick={details}>{t('home_details')}</ChunkyButton>
  // Line under the big number for a saving goal with something saved: "{amount} to go", plus the value in the Currency
  // choice when there is a live rate (same amount as the count-up, so they move together). Like the header pill, the
  // value is dropped when it would push the line to a second line (a very large amount in a long-valued currency): the
  // amount stays, the value hides. Judged on the final value (a hidden copy), never per count-up frame. Display only.
  const toGoAmount = fmtNim(Math.round(remainingShown), lang)
  const toGoFiat = fmtFiatValue(Math.round(remainingShown), fiat, lang)
  const toGoFiatFinal = toGoFiat ? fmtFiatValue(p.remaining, fiat, lang) : null
  const fit = useRef(null)
  const [fiatFits, setFiatFits] = useState(true)
  useLayoutEffect(() => {
    const el = fit.current
    if (!el) { setFiatFits(true); return undefined }
    const check = () => {
      const r = document.createRange()
      r.selectNodeContents(el)
      const tops = new Set([...r.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top)))
      setFiatFits(tops.size <= 1)
    }
    check()
    if (typeof ResizeObserver !== 'function') return undefined
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [toGoFiatFinal, lang])
  const toGoLine = toGoFiat && fiatFits
    ? t('goal_to_go_fiat', { amount: toGoAmount, fiat: toGoFiat })
    : t('goal_to_go', { amount: toGoAmount })
  return (
      <ChunkyCard as="section" className="hero goal-card gh2">
        <div className="top">
          <BrandLogo brand={brand} />
          <div className="tx"><div className="t1">{keepTail(itemLabel(t, goal))}</div><DateLine goal={goal} date={fmtDate(goal.deadline, lang)} days={t(p.daysLeft === 1 ? 'days_left_one' : 'days_left_other', { count: p.daysLeft })} /></div>
        </div>
        <div className="mid">
          {/* The ring opens this goal's Details, exactly like the Details button (same handler); the milestone and ready
              animations and the wallet's "open on that goal" note (onClickCapture) still run. */}
          <button type="button" className="ring-tap" aria-label={t('home_details')} onClick={details}>
            <GoalRing goal={goal} pct={pct} milestone={milestone} ready={rs} />
          </button>
          <div>
            <div className="n"><Num value={fmtNim(Math.round(savedShown), lang)} /> NIM</div>
            {rs
              ? <div className="m">{t('ready_home_line', { price: fmtNim(rs.price, lang) })}</div>
              : p.saved <= 0
                ? <div className="m">{t('goal_of_zero', { target: fmtNim(goal.targetNim, lang) })}</div>
                : <>
                    <div className="m">{toGoLine}</div>
                    {toGoFiatFinal && <div ref={fit} className="m m-measure" aria-hidden="true">{t('goal_to_go_fiat', { amount: fmtNim(p.remaining, lang), fiat: toGoFiatFinal })}</div>}
                  </>}
            <GoalStatus goal={goal} earned={earned?.byGoal[goal.id]} ready={rs} partly={earned?.gap != null && !switching} switching={switching} />
          </div>
        </div>
        <MilestonePath percent={pct * 100} pop={pop} />
        <CardIssueCompact goal={goal} onOpen={() => setIssueOpen(true)} />
        {issueOpen && (
          <Sheet label={t('avail_title')} onClose={() => setIssueOpen(false)}>
            <div className="ci-sheet">
              <div className="ci-sheet-logo"><BrandLogo brand={brand} /></div>
              <CardIssue goal={goal} force />
            </div>
          </Sheet>
        )}
        {low && (
          <div className="fd-low" role="note">
            <span className="ci-ic" aria-hidden="true"><Icon name="info" size={14} stroke={2.6} /></span>
            <span className="fd-low-tx"><b>{hasStk ? t('fd_low_title_staker') : t('fd_low_title', { amount: fmtNim(Math.floor(balance), lang) })}</b><small>{t('err_DEP_NOT_ENOUGH_hint')}</small></span>
          </div>
        )}
        <div className={`acts${low ? ' fd-acts-solo' : ''}`} ref={acts}>
          {main}
          {saving && <ChunkyButton variant="secondary" onClick={details}>{t('home_details')}</ChunkyButton>}
        </div>
      </ChunkyCard>
  )
}

// An unlocking goal's release, for its Home button (display only, read through getStaker like the release clock under
// the amount). Due once the chain's release time (chainReleaseAt) has passed, or once the chain shows the goal's NIM
// already retired (only step 3 left). No chain release time (unknown, or the 12 h 4 min fallback only): not due.
function useReleaseDue(goal) {
  const { address } = useApp()
  const unlocking = goal.status === 'unlocking'
  const amount = savedNim(goal)
  const [read, setRead] = useState(null) // { at, retired }
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!unlocking) return undefined
    let live = true
    getStaker(address)
      .then(async (st) => ({ at: await chainReleaseAt(st), retired: stageOf(st, amount).current === 'remove' }))
      .then((r) => { if (live) setRead(r) }, () => { /* chain unreadable: the wait keeps running */ })
    return () => { live = false }
  }, [unlocking, address, goal.id, amount])
  useEffect(() => {
    if (!unlocking) return undefined
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [unlocking])
  if (!unlocking || !read) return false
  return read.retired || (read.at != null && read.at <= Math.max(now, Date.now()))
}

// The goal card's date line (v1.0.8, display only): the dot's short label takes priority over the days left.
// The first form that fits on one line wins (styles: .t2.dl):
//   1 "{date} · {days left} · {label}"   2 "{date} · {label}"   3 "{date} · {days left}" (no label, as before)
// Checked before paint and again when the card's width changes. Screen readers always get the date and the days
// left (hidden visually in form 2); the label is aria-hidden, the dot's aria-label says it in full.
function DateLine({ goal, date, days }) {
  const { t } = useApp()
  const ref = useRef(null)
  // First deposit (2.1.16): no pace label at 0 NIM (the date line stays "{date} · {days left}", no "catch up").
  const pace = savedNim(goal) <= 0 ? null : goalPace(goal)
  const tone = pace ? `${pace.tone}${pace.lagWeeks}` : ''
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const check = () => {
      // Form 3 first: the line as it was. Where it wraps (narrow cards), forms 1 and 2 keep its height, so the card
      // never changes height.
      el.dataset.form = '3'
      el.style.minHeight = ''
      if (!tone) return
      const h3 = el.getBoundingClientRect().height // unrounded, so the card keeps its exact height
      for (const form of ['1', '2']) {
        el.dataset.form = form
        el.style.minHeight = `${h3}px`
        if (el.scrollWidth <= el.clientWidth) return
      }
      el.dataset.form = '3'
      el.style.minHeight = ''
    }
    check()
    const row = el.closest('.top')
    if (!row || typeof ResizeObserver !== 'function') return undefined
    const ro = new ResizeObserver(check)
    ro.observe(row)
    return () => ro.disconnect()
  }, [date, days, tone])
  const gift = giftOf(goal.id)
  // First deposit (2.1.16): the dot's pace label is dropped at 0 NIM (no "catch up" before anything is saved).
  return <div ref={ref} className="t2 dl">{gift ? <span className="gift-pill">{t('frd_gift_for', { name: gift.name })}</span> : <OccasionPill goalId={goal.id} />}{date}<span className="dl-days"> · {days}</span>{savedNim(goal) > 0 && <GoalDotLabel goal={goal} />}</div>
}

// The goal card's Add button with its small caption (v1.0.8, display only). The caption shows only when it fits on one
// line and "Add {nim} NIM" stays on one line; otherwise cap-off hides it and the button is exactly as before (same
// 46 px). Checked before paint and again when the button's width changes.
function AddButton({ label, caption, onClick }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !caption) return undefined
    const check = () => {
      el.classList.remove('cap-off')
      const main = el.firstElementChild
      const small = el.querySelector('small')
      const lh = parseFloat(getComputedStyle(main).lineHeight) || 16
      const fits = main.offsetHeight <= lh * 1.5 && small.scrollWidth <= small.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1
      el.classList.toggle('cap-off', !fits)
    }
    check()
    if (typeof ResizeObserver !== 'function') return undefined
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [label, caption])
  // Tap feel (4c): the onboarding tick on the Add press, only when Sound is on (playTick is silent otherwise).
  const tap = () => { playTick(); onClick?.() }
  if (!caption) return <ChunkyButton variant="primary" onClick={tap}>{label}</ChunkyButton>
  return <ChunkyButton variant="primary" ref={ref} className="cap" onClick={tap}><span>{label}</span><small>{caption}</small></ChunkyButton>
}

// The pace band (Goal Details). dot: the status dot at its start; children: the late band's actions.
export function PaceLine({ pace, lagWeeks = 0, dot = null, children = null }) {
  const { t, lang } = useApp()
  const amount = fmtNim(pace.amount, lang)
  const date = fmtDate(pace.date, lang)
  const [tone, text] = pace.kind === 'late' ? ['band-red', t('goal_pace_late', { n: lagWeeks, amount, date })]
    : pace.kind === 'behind' ? ['band-warn', t('goal_pace_behind', { amount, date })]
    : pace.kind === 'ahead' ? ['band-mint', t('goal_pace_ahead', { date })]
    : ['band-mint', t('goal_pace_on', { amount, date })]
  if (!dot && !children) return <div className={tone}>{text}</div>
  return (
    <div className={`${tone} pace-band`}>
      {dot}
      <div className="pace-body"><span>{text}</span>{children}</div>
    </div>
  )
}
