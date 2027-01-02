import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { fullscreen, startFullscreen } from './lib/fullscreen.js'
import { initLastVisit, recordEarned } from './lib/lastVisit.js'
import { audioContext, playTing, resumeShared } from './lib/sound.js'
import { connect, getBalanceNim, host, isDemo, listAccountsWithBalance, readStaker } from './lib/nimiq.js'
import { configureStats, dailyDue, flush, markDaily, snapshotData, track } from './lib/stats.js'
import { stakeSummary } from './lib/earned.js'
import { primePayouts } from './lib/payouts.js'
import { noteVisit, launchGrowth, earnedAtLaunch } from './lib/earnLog.js'
import { shouldShow as momentShouldShow, localDay, GROW_BADGES } from './lib/rewardMoment.js'
import { checkedPool, currentPool } from './lib/pools.js'
import { switchStore } from './lib/poolSwitch.js'
import { getPrices } from './lib/price.js'
import { makeT } from './lib/i18n.js'
import { getGoal, listGoals, progress, tidyInstant } from './lib/goals.js'
import { pruneOrders } from './lib/orders.js'
import { moveGoalsOnce } from './lib/goalsMove.js'
import { initBurst, levelBandToAnnounce } from './lib/seen.js'
import { markNewsSeen } from './lib/newsSeen.js'
import { catalogFromServer, loadCatalog, subscribeCatalog } from './lib/catalog.js'
import { bannerTarget, collectBackInStock } from './lib/watch.js'
import { warmServer } from './lib/api.js'
import { startupMark } from './lib/startup.js'
import { migratePrefs, prunePrefs } from './lib/prefs.js'
import { catalogBrands } from './lib/brands.js'
import { migrateStampedOnce } from './lib/collection.js'
import { readSimulateParam } from './lib/errors.js'
import { startThemeAuto } from './lib/theme.js'
import { restoreY, withScroll } from './lib/scrollMemory.js'
import Home from './screens/Home.jsx'
import Catalog from './screens/Catalog.jsx'
import Plan from './screens/Plan.jsx'
import Goal from './screens/Goal.jsx'
import Unlock from './screens/Unlock.jsx'
import Redeem from './screens/Redeem.jsx'
import Done from './screens/Done.jsx'
import Lab from './screens/Lab.jsx'
import Splash from './screens/Splash.jsx'
import { splashMinMs, splashMinFromConnect } from './lib/splashTiming.js'
import { saveSplashBrands } from './lib/splashBrands.js'
import Onboarding from './screens/Onboarding.jsx'
import Stake from './screens/Stake.jsx'
import PoolRewards from './screens/PoolRewards.jsx'
import Insights from './screens/Insights.jsx'
import History from './screens/History.jsx'
import More from './screens/More.jsx'
import Profile from './screens/Profile.jsx'
import Collection from './screens/Collection.jsx'
import Legal from './screens/Legal.jsx'
import Faq from './screens/Faq.jsx'
import Accounts, { AddPreference } from './screens/Accounts.jsx'
import Preferences from './screens/Preferences.jsx'
import Friends from './screens/Friends.jsx'
import FriendProfile from './screens/FriendProfile.jsx'
import Wishlist from './screens/Wishlist.jsx'
import MyLook from './screens/MyLook.jsx'
import Boards from './screens/Boards.jsx'
import YearRecap from './screens/YearRecap.jsx'
import { ProfileBackSheet, JoinBoardsSheet } from './components/FriendsParts.jsx'
import { RankSheet } from './components/LookParts.jsx'
import { rankToAnnounce, markRankSeen } from './lib/looks.js'
import { isOn as friendsIsOn, enabled as friendsEnabled, getState as friendsGetState, syncQuiet, setPendingCode, me as loadMe, ensureEncKeyQuiet, loadFriends } from './lib/friends.js'
import { nextReveal, markRevealSeen } from './lib/reveal.js'
import { gbToAnnounce, lineKey } from './lib/giftBanners.js'
import GiftReveal from './components/GiftReveal.jsx'
import { refreshBoards, clearQueue as clearBoardsQueue, onAnyBoard } from './lib/boards.js'
import { Icon, TabBar, TAB_ROUTES } from './components/ui.jsx'
import { preloadAvatar } from './components/Avatar.jsx'
import { readSnap } from './lib/homeSnap.js'
import RewardMoment from './components/RewardMoment.jsx'
import { enqueueMoment } from './lib/dibMoments.js'
import HowItWorks from './components/HowItWorks.jsx'
import BadgeStamp from './components/BadgeStamp.jsx'
import { BackInStock } from './components/NotifyRow.jsx'
import { check as checkBadges, getBadges } from './lib/badges.js'
import { syncChipRecords, receiveChipIns, recheckChipPending, chipSentCount } from './lib/chipIn.js'
import { storeThanks, markThanksMomentShown, markThanksSeen } from './lib/together.js'
import { getDailyDays, getQuestsDone, levelOf, rankOf, recordVisit, xpSummary } from './lib/xp.js'
import { checkDaily, checkQuest, weeklyXp } from './lib/quests.js'
import { getMonthly, settleMonthly } from './lib/monthly.js'
import { shareBadge as sharePoster, shareMonth as sharePosterMonth, shareRewards as sharePosterRewards } from './lib/poster.js'
import { getName } from './lib/name.js'
import { bigSheetFor, catchUp14 } from './lib/bigUpdate.js'
import { NEWS } from './lib/news.js'
import { version as appVersion } from '../package.json'
import WhatsNewSheet from './components/WhatsNewSheet.jsx'
import { RestakeWatcher } from './components/Restake.jsx'

// The Lab (#lab) is a developer screen: only in demo mode or in a build made with VITE_LAB=1.
const labAllowed = () => import.meta.env.VITE_LAB === '1' || isDemo()

// The big-update sheet (components/WhatsNewSheet.jsx, lib/bigUpdate.js) stands back for a payment being checked
// (dibs.pending kind 'pay', the unknown-outcome lock) and for any other overlay already on screen; it is then tried
// again at the next launch. A bottom sheet (.sheet-bg), the badge banner (.bstamp), a milestone line (.ms-line) or the
// Day done stamp (.dq-done) all count as an overlay.
const payPending = () => { try { return JSON.parse(localStorage.getItem('dibs.pending'))?.kind === 'pay' } catch { return false } }
const overlayOpen = () => { try { return Boolean(document.querySelector('.sheet-bg, .bstamp, .ms-line, .dq-done')) } catch { return false } }
// The reward moment (v1.10.3): the switch (dibs.rewardMoment, missing = on, like Sound) and the last day it showed
// (dibs.rewardMomentDay, local date), both read here only; RewardMoment writes the day when it appears.
const momentOff = () => { try { return localStorage.getItem('dibs.rewardMoment') === 'off' } catch { return false } }
const momentLastDay = () => { try { return localStorage.getItem('dibs.rewardMomentDay') } catch { return null } }

const LANGS = ['en', 'fr', 'es']
const readLang = () => { try { const l = localStorage.getItem('dibs.lang'); return LANGS.includes(l) ? l : null } catch { return null } }
const hostLang = () => { try { const l = String(host.language() || '').slice(0, 2).toLowerCase(); return LANGS.includes(l) ? l : 'en' } catch { return 'en' } }

const AppCtx = createContext(null)
export const useApp = () => useContext(AppCtx)

const SCREENS = { home: Home, catalog: Catalog, plan: Plan, goal: Goal, unlock: Unlock, redeem: Redeem, done: Done, stake: Stake, poolRewards: PoolRewards, insights: Insights, history: History, profile: Profile, collection: Collection, more: More, browse: Catalog, legal: Legal, faq: Faq, accounts: Accounts, prefAdd: AddPreference, prefs: Preferences, friends: Friends, friendProfile: FriendProfile, wishlist: Wishlist, myLook: MyLook, boards: Boards, yearRecap: YearRecap }

// Back with nothing behind (after a reload, or a screen opened with reset): where each screen goes.
// Goals (home) has no parent: back from there leaves the app.
const HOME = { name: 'home', params: {} }
function parentOf(route) {
  const goalId = route.params?.goalId
  if (route.name === 'home') return null
  if (route.name === 'browse') return { name: 'more', params: {} }
  if (route.name === 'legal') return { name: 'more', params: {} }
  if (route.name === 'faq') return { name: 'more', params: {} }
  if (route.name === 'accounts' || route.name === 'prefs') return { name: 'more', params: {} }
  if (route.name === 'prefAdd') return { name: 'accounts', params: {} }
  if (route.name === 'insights') return { name: 'stake', params: {} }
  if (route.name === 'poolRewards') return { name: 'stake', params: {} }
  if (route.name === 'friends') return { name: 'profile', params: {} }
  if (route.name === 'friendProfile') return { name: 'friends', params: {} }
  if (route.name === 'wishlist') return { name: 'profile', params: {} }
  if (route.name === 'collection') return { name: 'profile', params: {} }
  if (route.name === 'myLook') return { name: 'profile', params: {} }
  if (route.name === 'boards') return { name: 'profile', params: {} }
  if (route.name === 'plan') return { name: 'catalog', params: route.params?.changeFor ? { changeFor: route.params.changeFor } : {} }
  if ((route.name === 'unlock' || route.name === 'redeem') && goalId) return { name: 'goal', params: { goalId } }
  return HOME
}

// Reduced motion: the splash then uses the 800 ms floor (leaves as soon as ready) instead of the full 2 s hold. Read
// once per launch, the same query Splash.jsx reads for its static look.
const reducedMotion = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }

// Back keeps your place: scroll the restored screen back to where the user was, once it has painted. Two rAF so the
// page has laid out before we measure its height, then one retry for content that loads a moment later. Always an
// instant jump (behavior: 'auto'), so reduced motion is honoured. y <= 0 means the top (handled by the caller).
function restoreScroll(y) {
  const jump = () => {
    try {
      const to = restoreY({ scrollY: y }, document.documentElement.scrollHeight, window.innerHeight)
      window.scrollTo({ top: to, left: 0, behavior: 'auto' })
    } catch { /* no window (tests): nothing to scroll */ }
  }
  try {
    requestAnimationFrame(() => requestAnimationFrame(() => { jump(); setTimeout(jump, 180) }))
  } catch { jump() }
}

// The screen in history.state survives a reload. One-shot params (the Dibs! stamp, a preset amount) are dropped,
// and a screen whose goal is gone falls back to Goals.
function restoredRoute(state, address) {
  const r = state?.dibs && state.route
  if (!r || !SCREENS[r.name]) return HOME
  const { created, amount, moveFrom, badge, badgeAt, ...params } = r.params || {} // eslint-disable-line no-unused-vars
  if (params.goalId && !getGoal(address, params.goalId)) return HOME
  return { name: r.name, params }
}

// Screens with a Nimiq Pay request open call this: Android back does nothing until it closes.
export function useBlockBack(active) {
  const { blockBack } = useApp()
  useEffect(() => (active ? blockBack() : undefined), [active, blockBack])
}

export default function App() {
  const [ready, setReady] = useState(false)
  const [fatal, setFatal] = useState(null)
  const [address, setAddress] = useState(null)
  const [walletAddress, setWalletAddress] = useState(null) // listAccounts()[0]: stable, unlike the funded HTLC address
  const [balance, setBalance] = useState(null)
  const [prices, setPrices] = useState(null)
  const [route, setRoute] = useState({ name: 'home', params: {} })
  const [history, setHistory] = useState([])
  const [toastText, setToastText] = useState(null)
  const toast = useCallback((text) => { setToastText(text); clearTimeout(window.__dibsToast); window.__dibsToast = setTimeout(() => setToastText(null), 4000) }, [])
  const closeToast = useCallback(() => { clearTimeout(window.__dibsToast); setToastText(null) }, [])
  const [labHash, setLabHash] = useState(() => location.hash === '#lab')
  const isLab = labHash && labAllowed()
  // Language: the user's choice (dibs.lang) wins, else Nimiq Pay's language, else en.
  const [langPick, setLangPick] = useState(readLang)
  const lang = useMemo(() => langPick || hostLang(), [langPick, ready])
  const t = useMemo(() => makeT(lang), [lang])
  const setLang = useCallback((l) => {
    if (!LANGS.includes(l)) return
    try { localStorage.setItem('dibs.lang', l) } catch { /* private mode */ }
    setLangPick(l)
  }, [])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  // Appearance on Auto: follow the phone's light/dark setting live (lib/theme.js). index.html set the look before the
  // first paint; this wires the live follow for as long as the choice stays Auto. One listener, started once on launch.
  useEffect(() => { startThemeAuto() }, [])

  // Landing: splash at least 800 ms, onboarding on first run without waiting for the wallet.
  const [onboarded, setOnboarded] = useState(() => { try { return localStorage.getItem('dibs.onboarded') === '1' } catch { return false } })
  // Instant Home (Dibs 2.0 part 13b): a same-day snapshot (lib/homeSnap.js) lets Home paint behind the splash, so the
  // splash can leave at the 800 ms minimum while start() refreshes in the background. The snapshot is read once at
  // launch; `instant` holds for the whole session. v2.1.2: the splash shows on EVERY open (the same-day skip is gone);
  // the snapshot no longer hides the splash, it only lets it leave early (splashDone below) and feeds the faded Home.
  const [homeSnap] = useState(() => {
    let onb = false
    try { onb = localStorage.getItem('dibs.onboarded') === '1' } catch { /* private mode */ }
    return onb ? readSnap(Date.now()) : null // useInstantHome() is the same rule, kept pure and tested on its own
  })
  const instant = homeSnap != null
  const [splashMin, setSplashMin] = useState(false)
  const [connected, setConnected] = useState(false) // v2.1.8: set when connect() resolves; starts the 2 s splash minimum
  const [splashGone, setSplashGone] = useState(false) // v2.1.2: the splash shows on every launch (no same-day skip)
  const hideSplash = useCallback(() => setSplashGone(true), [])
  // Reward moment (v1.10.3, lib/rewardMoment.js, components/RewardMoment.jsx): shown on a returning launch where the
  // staking total grew. `moment` is { growth, pool, badge } once it should render; `launchSnap` is the launch's facts
  // from the same read that feeds the Home line (built in runBadgeCheck). One decision per launch (landingDecided).
  const [moment, setMoment] = useState(null)
  const [launchSnap, setLaunchSnap] = useState(null)
  const landingDecided = useRef(false)
  const launchSnapRef = useRef(null)
  const launchFactsRef = useRef(null)
  const splashGoneAt = useRef(null)
  useEffect(() => { if (splashGone && splashGoneAt.current == null) { splashGoneAt.current = performance.now(); startupMark('splashGone') } }, [splashGone])
  // v2.1.8: for a returning user with normal motion the 2 s minimum starts when connect() resolves, so the splash is seen
  // for 2 s AFTER Nimiq Pay's Connect popup closes (the user tapped Connect, or the host connected with no popup), then
  // leaves as soon as the app is ready. Reduced motion (the 800 ms floor) and the first run count from launch, unchanged.
  // A failed connect never sets `connected`, so the timer never starts; splashDone lets a fatal error leave at once below.
  useEffect(() => {
    const reduced = reducedMotion()
    if (splashMinFromConnect({ reduced, onboarded }) && !connected) return undefined // wait for connect() to resolve
    const id = setTimeout(() => setSplashMin(true), splashMinMs(reduced))
    return () => clearTimeout(id)
  }, [connected, onboarded])
  // First run: right after the slides and the name step, "Welcome, {name}" then straight to Home. The How Dibs works
  // pop-up no longer shows (v1.9.1): the 'steps' stage is skipped, but dibs.introSeen is still written so it never
  // appears later. HowItWorks stays mounted on the (now unreachable) 'steps' branch and is still used by Home.
  const [intro, setIntro] = useState(null) // null | 'steps' (the 'welcome' pop-up is gone; intro stays null in practice)
  const endIntro = useCallback(() => { setIntro(null); window.scrollTo(0, 0) }, [])
  // opts.open: 'catalog' when the user picked categories on screen 2 (their brands come first, lib/obCats.js); else the
  // usual first screen (Home). Dibs 2.0: screen 6 greets the user by name, so the old "Welcome, {name}" popup no longer
  // shows (dibs.introSeen is written here so it never fires later either).
  // opts.open: a screen to open once the app is ready (deferred, since start() sets the launch route and ready together,
  // and may finish after onboarding does). Screen 6's Get started passes 'catalog' when the user picked categories.
  const [pendingOpen, setPendingOpen] = useState(null)
  const pendingOpenRef = useRef(null) // start() re-runs as the address settles; it reads the intent here each time
  const finishOnboarding = useCallback((opts = {}) => {
    try { localStorage.setItem('dibs.onboarded', '1') } catch { /* private mode */ }
    try { localStorage.setItem('dibs.ob2', '1') } catch { /* private mode */ } // finished the 2.0 onboarding: the Home Friends card may show (lib/friendsCard.js)
    try { localStorage.setItem('dibs.bigSeen', appVersion) } catch { /* private mode */ } // a fresh arrival has seen this version
    try { localStorage.setItem('dibs.bigSeen14b', '1') } catch { /* private mode */ } // a new user does not need the 1.4 catch-up
    try { localStorage.setItem('dibs.introSeen', '1') } catch { /* private mode */ } // screen 6 already greeted
    markNewsSeen() // someone who just arrived has nothing unread: no dot on More
    setOnboarded(true)
    if (opts.open) { pendingOpenRef.current = opts.open; setPendingOpen(opts.open) }
    window.scrollTo(0, 0)
  }, [])
  // More > How it works: the same three slides, reopened over the app.
  const [howTo, setHowTo] = useState(false)
  const showHowTo = useCallback(() => { setHowTo(true); window.scrollTo(0, 0) }, [])
  const closeHowTo = useCallback(() => { setHowTo(false); window.scrollTo(0, 0) }, [])

  // Badges (lib/badges.js): checked on the phone when the app is ready, after each route change, after refreshBalance
  // and when the goal ledger changes. New ones queue for the stamp (components/BadgeStamp.jsx), one at a time.
  const [stamps, setStamps] = useState([])
  // Sold out for now: a watched product the catalogue now reports in stock raises the "Back in stock" banner, queued
  // after the badge stamp. Checked whenever the catalogue loads (app open) or is refreshed (the Catalog retry flips
  // fromServer and notifies). The diff and the watch list live on the phone (lib/watch.js); nothing leaves the device.
  const [backBanner, setBackBanner] = useState(null)
  useEffect(() => {
    const check = () => {
      try { if (catalogFromServer()) { const back = collectBackInStock(catalogBrands()); if (back.length) setBackBanner((cur) => cur || back) } } catch { /* display only */ }
    }
    check()
    return subscribeCatalog(check)
  }, [])
  const addressRef = useRef(null)
  addressRef.current = address
  const earnedCache = useRef({ address: null, at: 0, value: null })
  const runBadgeCheck = useCallback(async () => {
    const addr = addressRef.current
    if (!addr) return
    const c = earnedCache.current
    // The earned figure the app already reads (Stake, Profile), read from the chain at most once a minute here.
    if (c.address !== addr || Date.now() - c.at > 60_000) {
      c.address = addr
      c.at = Date.now()
      try {
        const sum = stakeSummary(await readStaker(addr), addr)
        startupMark('stakes') // the staking numbers are in (display only; Home is already fresh on balance + rate)
        c.value = sum.earned
        recordEarned(c.value) // Welcome back: earned since the last visit (lib/lastVisit.js)
        // v1.10 "Your rewards": note this reading in the visit log (lib/earnLog.js), the same read, no new request.
        // Reliable = earned is a number, no stake gap (not on hold), no pool switch under way (settling already makes
        // earned null). previousEarned() inside noteVisit seeds day one from dibs.lastEarned.
        const pool = checkedPool(currentPool())?.name ?? null
        const reliable = Number.isFinite(sum.earned) && sum.gap == null && !switchStore.get()
        noteVisit(addr, { earned: sum.earned, since: sum.since, pool, reliable })
        // v1.10.3 "Reward moment": the launch facts from this same read, once per launch. growth needs earnedAtLaunch,
        // which noteVisit has just captured; 'first' is never a reward moment (there is nothing yet to show growth from).
        if (!launchFactsRef.current) {
          launchFactsRef.current = {
            earned: sum.earned, inGoals: sum.inGoals, pool,
            reliable: reliable && sum.state !== 'first',
            growth: launchGrowth(sum.earned, earnedAtLaunch(addr)),
          }
        }
      } catch { /* chain unreadable: keep the last figure */ }
    }
    // Daily quests (lib/quests.js): keep today's set live and complete the Add NIM quest from the ledger, before the
    // badge check reads the daily records.
    try { checkDaily(listGoals(addr)) } catch { /* display only */ }
    const ids = await checkBadges({ goals: listGoals(addr), earnedNim: c.value ?? 0, dailyDays: getDailyDays(), weeklyDone: getQuestsDone().length, monthly: getMonthly(), chipSent: chipSentCount() })
    // Level up (lib/seen.js): a "lvl:N" item in the same queue, after any badge. The first run of this version stores
    // the current level silently.
    let lvl = null
    try { lvl = levelBandToAnnounce(xpSummary({ goals: listGoals(addr), badges: getBadges() }).level) } catch { /* display only */ }
    const add = [...ids, ...(lvl ? [`lvl:${lvl}`] : [])]
    if (add.length) {
      setStamps((q) => {
        const [head, ...rest] = q // the item on screen keeps its place
        const next = [...rest, ...add.filter((id) => !q.includes(id))]
        const isLvl = (id) => id.startsWith('lvl:')
        return [...(head ? [head] : []), ...next.filter((id) => !isLvl(id)), ...next.filter(isLvl)]
      })
    }
    // Quest of the week (lib/quests.js): picked at the first check of the week; a toast the first time it is done.
    try { const w = checkQuest(listGoals(addr)); if (w.justDone) { toastRef.current?.(tRef.current('quest_done_toast', { xp: weeklyXp(w.quest.id) })); playTing() } } catch { /* display only */ }
    // Monthly challenge (lib/monthly.js): once this month's 20 quests are done, mark the reward (once), then earn the
    // month badge through the normal badge path so it carries its +50 XP and shows the usual new-badge stamp. Runs after
    // the daily and weekly checks and on every app start, so a quest finished just before midnight is caught next launch.
    try {
      if (settleMonthly()) {
        const mids = await checkBadges({ goals: listGoals(addr), earnedNim: c.value ?? 0, dailyDays: getDailyDays(), weeklyDone: getQuestsDone().length, monthly: getMonthly(), chipSent: chipSentCount() })
        if (mids.length) setStamps((q) => { const [head, ...rest] = q; const next = [...rest, ...mids.filter((id) => !q.includes(id))]; const isLvl = (id) => id.startsWith('lvl:'); return [...(head ? [head] : []), ...next.filter((id) => !isLvl(id)), ...next.filter(isLvl)] })
      }
    } catch { /* display only */ }
    // v1.10.3 "Reward moment": the launch snapshot for the landing decision, built once, after this launch's badge check
    // so any newly earned staking badge (group 'grow') can be folded into the popup instead of getting its own band.
    if (launchFactsRef.current && !launchSnapRef.current) {
      const growBadge = ids.find((id) => GROW_BADGES.includes(id)) || null
      launchSnapRef.current = { ...launchFactsRef.current, growBadge }
      setLaunchSnap(launchSnapRef.current)
    }
  }, [])
  const toastRef = useRef(null)
  const tRef = useRef(null)
  const badgeCheckRef = useRef(runBadgeCheck)
  badgeCheckRef.current = runBadgeCheck

  const refreshBalance = useCallback(async (addr = address) => {
    if (!addr) return
    try { setBalance(await getBalanceNim(addr)); startupMark('balance') } catch { /* older hosts: no getBalance */ }
    badgeCheckRef.current()
  }, [address])

  // Home is fresh once the chain data it needs is in (the free balance; the address and goal amounts are already in)
  // and the fiat rate has landed or this long has passed. The rate never keeps Home faded past this (2.1.3): until a
  // live rate lands the header falls back to the last saved rate (lib/fiatValue.js chooseFiat).
  const RATE_WAIT_MS = 2000
  const start = useCallback(async () => {
    setFatal(null)
    startupMark('splashShown') // the first start(): the app has begun drawing (performance.now is ms since page load)
    initLastVisit() // the last visit's earned figure, read before this launch writes it
    migratePrefs() // 1.0.1 dibs.region.<brand> keys -> dibs.prefs (Your accounts)
    warmServer() // 2.1.3: wake the orders server during the Connect sheet so the catalogue is warm; never blocks Home
    try {
      await connect()
      startupMark('connect')
      setConnected(true) // v2.1.8: the Connect popup is gone; start the 2 s splash minimum now (returning user, normal motion)
      startFullscreen() // supported only inside Nimiq Pay; never blocks the start
      configureStats({ demo: isDemo() })
      readSimulateParam() // ?sim works in demo mode only, so read it once we know the mode
      const accounts = await listAccountsWithBalance()
      startupMark('address')
      const wallet = accounts[0]?.address || null
      setWalletAddress(wallet)
      preloadAvatar(wallet) // the Welcome back avatar is drawn before the splash leaves
      const funded = accounts.filter((a) => a.nim > 0).sort((a, b) => b.nim - a.nim)
      const addr = (funded[0] || accounts[0]).address
      moveGoalsOnce(localStorage, addr, Date.now()) // v1.2.9: one-time move of the old per-address keys into dibs.goals
      tidyInstant(addr) // 2.1: drop instant-buy records a crashed session left empty (no payment, order or lock, 1h+ old)
      pruneOrders(listGoals(addr).map((g) => g.id)) // 2.2.1: forget a stored locked price whose goal is gone

      initBurst(listGoals(addr), (g) => progress(g) >= 1) // first run of this version: no burst for goals already full
      migrateStampedOnce(listGoals(addr)) // 2.0.2: brands already got are marked stamped, so no pop-up for old cards
      setAddress(addr)
      // The fiat rate for the $ line: start it now (it needs no card and no server). Home will not wait on it past
      // RATE_WAIT_MS (the race below); until a live rate lands, useFiat shows the last saved rate.
      const ratePrimed = getPrices().then((p) => { setPrices(p); startupMark('rate') }).catch(() => {})
      // The chain data Home needs to be fresh: the free balance (the Add NIM E2/E3 gate). Awaited, with the rate race.
      const balancePrimed = refreshBalance(addr)
      await Promise.all([balancePrimed, Promise.race([ratePrimed, new Promise((r) => setTimeout(r, RATE_WAIT_MS))])])
      startupMark('homeFresh')
      // The catalogue and every Render server load AFTER Home is fresh, never before: a sleeping server can no longer
      // keep Home faded or Add NIM off. The catalogue updates its own screen (Catalog) when it arrives.
      loadCatalog().then(() => { if (catalogFromServer()) prunePrefs(catalogBrands()); startupMark('catalog') }).catch(() => {})
      // Home shows the welcome screen to new users and the hub to returning ones (UI v2.2).
      // After a reload, the screen that was open comes back (its back goes to the screen's parent). Onboarding can ask
      // to land on another screen (the catalogue, after picking categories): start() re-runs while address settles, so
      // it reads the intent from a ref each time, not once, and never resets over it.
      const open = pendingOpenRef.current
      setRoute(open ? { name: open, params: {} } : restoredRoute(window.history.state, addr))
      setHistory(open ? [HOME] : [])
      setReady(true)
    } catch (e) {
      setFatal(e)
    }
  }, [refreshBalance])

  useEffect(() => { start() }, [start])

  // Onboarding asked to open a screen (the catalogue, when categories were picked): do it once the app is ready, so it
  // lands on top of start()'s launch route (which is set together with ready) instead of racing it.
  useEffect(() => {
    if (!ready || !pendingOpen) return
    // The ref stays set so start()'s address-settle re-runs keep landing here too; it lives only for this session.
    setHistory([HOME])
    setRoute({ name: pendingOpen, params: {} })
    setPendingOpen(null)
    window.scrollTo(0, 0)
  }, [ready, pendingOpen])

  // Usage stats (only with consent, see lib/stats.js): once a day app_open and the Stake tab's own numbers,
  // and whatever an earlier open could not send. Read only; never waits on anything.
  useEffect(() => {
    if (!ready || !address) return
    recordVisit() // XP and the weekly rhythm (lib/xp.js): one entry per local day, on this phone only
    if (dailyDue('open')) { track('app_open', { lang }); markDaily('open') } else flush()
    if (!dailyDue('snapshot')) return
    readStaker(address).then((st) => {
      const goalsActive = listGoals(address).filter((g) => g.status !== 'redeemed' && g.status !== 'withdrawn').length
      track('snapshot', snapshotData(stakeSummary(st, address), goalsActive))
      markDaily('snapshot')
    }).catch(() => { /* chain unreadable: try on the next open */ })
  }, [ready, address]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready && address) runBadgeCheck() }, [ready, address, route, runBadgeCheck])
  // v1.10 "Your rewards": the once-per-launch read of the pool's payouts (lib/payouts.js). Non-blocking and cached;
  // nothing on screen changes in this part. Reads the staker itself, then lists its transactions through the same
  // endpoint. Guarded so it runs once per wallet per launch.
  useEffect(() => { if (ready && address) primePayouts(address) }, [ready, address])
  // The splash cards read their brands from localStorage so they never wait for the catalogue; save the current
  // popular picks once the app is ready (the catalogue has loaded by then) for the next launch. Display only.
  useEffect(() => { if (ready) saveSplashBrands() }, [ready])
  // Friends: the one-time "profile is back" sheet (a restore fires dibs:friends:back), and the once-per-launch
  // upload of shared data when Friends is on. Both are no-ops with Friends off or friendsUrl empty.
  const [backSheet, setBackSheet] = useState(false)
  useEffect(() => {
    const on = () => setBackSheet(true)
    window.addEventListener('dibs:friends:back', on)
    return () => window.removeEventListener('dibs:friends:back', on)
  }, [])
  const friendsSynced = useRef(false)
  useEffect(() => {
    if (!ready || !address || friendsSynced.current) return
    if (friendsEnabled() && friendsIsOn()) {
      friendsSynced.current = true
      recordVisit() // make sure today's visit is in the ledger before the shared Profile XP is computed and uploaded
      syncQuiet(address) // uploads the shared level with the Profile XP (feeds both boards; Global ranks by level)
      Promise.resolve(refreshBoards()).finally(() => startupMark('friends')) // Friends server answered (background)
      clearBoardsQueue() // drop any deposit hashes left over from before v1.7.12 (deposits are no longer reported)
      syncChipRecords(address).catch(() => { /* chip-in records: retry on the next goals change */ }) // keep records in step at open
      recheckChipPending().catch(() => { /* a chip-in left in flight: finish it quietly (post, confirm) or let it wait */ })
      loadFriends().catch(() => { /* fills the id->name/avatar cache (lib/friends.js) for chip-in cards and the moment */ })
    }
  }, [ready, address])
  useEffect(() => {
    let timer
    const onGoals = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        badgeCheckRef.current()
        // v2.2 chip in: sync the server records from the same place goals are saved, so a goal that reached 100 %,
        // started unlocking or was deleted drops its record at once and no screen can forget it. Quiet.
        if (friendsEnabled() && friendsIsOn() && addressRef.current) syncChipRecords(addressRef.current).catch(() => {})
      }, 300)
    }
    window.addEventListener('dibs:goals', onGoals)
    return () => { clearTimeout(timer); window.removeEventListener('dibs:goals', onGoals) }
  }, [])
  // Audio: every tap (capture, passive) creates the shared context the first time and resumes it later, so sounds
  // that follow (NIM added, a badge) can play. Back to visible: resume it if it exists (iOS suspends it).
  useEffect(() => {
    const unlock = () => { try { audioContext() } catch { /* no audio */ } }
    const onVisible = () => { if (document.visibilityState === 'visible') resumeShared() }
    const opts = { capture: true, passive: true }
    window.addEventListener('pointerdown', unlock, opts)
    window.addEventListener('keydown', unlock, opts)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('pointerdown', unlock, opts)
      window.removeEventListener('keydown', unlock, opts)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  // Full screen: the status bar band shows only while the page is scrolled (html.fs-scrolled, scrollY > 4).
  useEffect(() => {
    const root = document.documentElement
    let listening = false
    const onScroll = () => root.classList.toggle('fs-scrolled', window.scrollY > 4)
    const sync = () => {
      const on = fullscreen.get().on
      if (on && !listening) { window.addEventListener('scroll', onScroll, { passive: true }); listening = true; onScroll() }
      if (!on && listening) { window.removeEventListener('scroll', onScroll); listening = false; root.classList.remove('fs-scrolled') }
    }
    sync()
    const unsub = fullscreen.subscribe(sync)
    return () => { unsub(); if (listening) window.removeEventListener('scroll', onScroll); root.classList.remove('fs-scrolled') }
  }, [])
  useEffect(() => {
    const onHash = () => setLabHash(location.hash === '#lab')
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = useCallback((name, params = {}) => {
    setHistory((h) => [...h, withScroll(route, window.scrollY)]) // stamp where we leave this screen, for back()
    setRoute({ name, params })
    window.scrollTo(0, 0)
  }, [route])
  // A ?friend=CODE link: with Friends on, open Add by code prefilled; with Friends off, remember the code for after
  // turn-on (never auto-send an invite). Read from location.search, like ?sim and #lab. Runs once.
  const friendParamDone = useRef(false)
  useEffect(() => {
    if (!ready || friendParamDone.current) return
    friendParamDone.current = true
    let code = null
    try { const m = location.search.match(/[?&]friend=([A-Za-z0-9-]+)/); code = m ? m[1] : null } catch { code = null }
    if (!code || !friendsEnabled()) return
    if (friendsIsOn()) go('friends', { addCode: code })
    else setPendingCode(code)
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // While a Nimiq Pay request is open (deposit, unlock step, payment), back is blocked: counter of open requests.
  const blocks = useRef(0)
  const blockBack = useCallback(() => {
    blocks.current += 1
    let done = false
    return () => { if (!done) { done = true; blocks.current -= 1 } }
  }, [])
  // The previous screen, or the screen's parent when nothing is behind it. False when there is nowhere to go.
  const back = useCallback(() => {
    if (blocks.current > 0) return false
    const prev = history.at(-1)
    const target = prev || parentOf(route)
    if (!target) return false
    if (prev) setHistory(history.slice(0, -1))
    setRoute(target)
    // A screen we came from (prev) goes back to its saved scroll; a parentOf target has none, so it goes to the top.
    if (prev && target.scrollY > 0) restoreScroll(target.scrollY)
    else window.scrollTo(0, 0)
    return true
  }, [history, route])
  // A screen opened with reset sits on top of Goals: back from a tab, Done or a new goal goes to Goals.
  const reset = useCallback((name = 'home', params = {}) => { setHistory(name === 'home' ? [] : [HOME]); setRoute({ name, params }) }, [])
  const canGoBack = history.length > 0 || Boolean(parentOf(route))
  const isBlocked = useCallback(() => blocks.current > 0, [])
  const endStamp = useCallback(() => setStamps((q) => q.slice(1)), [])
  // Share on X (lib/poster.js). Sharing earns nothing from v2.1.7 on: navigator.share resolves as soon as a target app
  // is picked, not when the post is made, so the app cannot tell a real share from a cancelled one. No new share XP and
  // no new Spread the word badge are recorded. The share itself (poster, sheet, fallback) still runs; XP and badges
  // already earned stay. recordShare only refreshes the badge view after the sheet closes.
  const recordShare = useCallback(() => { runBadgeCheck() }, [runBadgeCheck])
  const shareBadge = useCallback(async (badgeId) => {
    let result = 'failed'
    // The poster's chips: the current level and rank (lib/xp.js).
    let chips = []
    try {
      const { level } = levelOf(xpSummary({ goals: listGoals(address), badges: getBadges() }).xp)
      chips = [t('level_n', { n: level }), t(`rank_${rankOf(level).id}`)]
    } catch { /* poster without chips */ }
    try { result = await sharePoster(badgeId, { t, name: getName(), toast, chips }) } finally {
      recordShare()
    }
    return result
  }, [t, toast, recordShare, address])
  // Share your month (components/ShareMonth.jsx builds the stats, label and logos): the same share path as a badge. The
  // share records no XP (v2.1.7).
  const shareMonth = useCallback(async ({ stats, monthLabel, logos }) => {
    let result = 'failed'
    try { result = await sharePosterMonth({ stats, monthLabel, logos, t, lang, toast }) } finally {
      recordShare()
    }
    return result
  }, [t, lang, toast, recordShare])
  // Share your rewards (components/ShareRewards.jsx): the same share path. The share records no XP (v2.1.7).
  const shareRewards = useCallback(async ({ earned, since, pool, points }) => {
    let result = 'failed'
    try { result = await sharePosterRewards({ earned, since, pool, points, t, lang, toast }) } finally {
      recordShare()
    }
    return result
  }, [t, lang, toast, recordShare])

  // Big-update sheet (components/WhatsNewSheet.jsx, lib/bigUpdate.js): once per launch, the moment Welcome back has
  // closed and Home is showing. Closing it (any way) saves dibs.bigSeen so it never comes back for that release.
  const [bigSheet, setBigSheet] = useState(null)
  const [joinSheet, setJoinSheet] = useState(false) // the join-the-leaderboard sheet opened from the What's new sheet
  const [rankSheet, setRankSheet] = useState(null) // { rank, level } when a new rank was reached, waiting to be shown
  // A What's new row with sheet: 'joinBoards' opens the join sheet when the phone is on no board, else the board screen.
  const openAppSheet = useCallback((s) => { if (s === 'joinBoards') { if (onAnyBoard()) go('boards'); else setJoinSheet(true) } }, [go])
  const bigTried = useRef(false)
  // Gift reveal (components/GiftReveal.jsx): a friend's gift opens full screen. It sits between Welcome back and the
  // big-update sheet, so both the big-update and rank sheets wait while it is decided or open. Never delays launch: the
  // gifts come from the one GET /v1/me the app makes at launch (Friends on only); if it is slow or fails, revealReady
  // still settles (no reveal) and the rest proceeds, so the reveal simply waits for the next launch.
  const [revealGift, setRevealGift] = useState(null)
  const [revealReady, setRevealReady] = useState(false)
  const giftsRef = useRef(null)
  const revealTried = useRef(false)
  const closeReveal = useCallback(() => setRevealGift((g) => { if (g) markRevealSeen(g); return null }), [])
  useEffect(() => {
    if (!ready || !address) return undefined
    if (!(friendsEnabled() && friendsIsOn())) { setRevealReady(true); return undefined }
    ensureEncKeyQuiet() // register this phone's gift-box key if the server does not have it (quiet)
    let live = true
    loadMe()
      .then((r) => {
        if (!live) return
        giftsRef.current = Array.isArray(r?.gifts) ? r.gifts : []
        // v2.2 chip in: verify each relayed notice on the chain and show only what checks out (queues the Dib moment,
        // leaves a History row). Dropped silently if it does not check out; the server notice is marked seen either way.
        if (Array.isArray(r?.chipIns) && r.chipIns.length) receiveChipIns(r.chipIns).catch(() => {})
        // v2.2.2 together: a friend you chipped in to said thanks. Store the new notices, queue one cheer Dib moment
        // each (the line names the owner and brand, the message follows in quotes), then mark them seen so the server
        // drops them. The thanks stay on the phone for History. No amount, address or hash is in the notice.
        if (Array.isArray(r?.chipThanks) && r.chipThanks.length) {
          for (const n of storeThanks(r.chipThanks)) {
            enqueueMoment('tg_moment', { from: n.ownerId, brand: n.brandKey || null, msg: n.message || null })
            markThanksMomentShown(n.id)
            markThanksSeen(n.id).catch(() => { /* the server drops it on its own TTL too */ })
          }
        }
      })
      .catch(() => { if (live) giftsRef.current = [] })
      .finally(() => { if (live) setRevealReady(true) })
    return () => { live = false }
  }, [ready, address])
  // Decide the reveal once, the moment Welcome back has closed and Home is clear (same gating as the big-update sheet).
  useEffect(() => {
    if (revealTried.current || !revealReady || !ready || !splashGone || isLab) return
    if (intro || howTo || moment || route.name !== 'home') return // v1.10.3: also wait for the reward popup
    if (stamps.length || payPending() || overlayOpen() || blocks.current > 0) return
    revealTried.current = true // decided once this launch
    const g = nextReveal(giftsRef.current || [])
    if (g) setRevealGift(g)
  }, [revealReady, ready, splashGone, isLab, intro, howTo, moment, route.name, stamps])
  const endBig = useCallback((after) => {
    setBigSheet((s) => {
      if (s) {
        try { localStorage.setItem('dibs.bigSeen', s.version) } catch { /* private mode */ }
        try { localStorage.setItem('dibs.bigSeen14b', '1') } catch { /* private mode */ } // the 1.4 catch-up is done
      }
      return null
    })
    if (after) after()
  }, [])
  useEffect(() => {
    if (bigTried.current || !ready || !splashGone) return
    // Order on launch: splash, then Welcome back, then the gift reveal, then this. Never over the Lab, the intro or How
    // it works, and only on Home. Wait while the reveal is still being decided or is open.
    if (isLab || intro || howTo || route.name !== 'home') return
    if (!revealReady || revealGift) return
    bigTried.current = true // decided once this launch; a blocker now means it waits for the next launch
    if (stamps.length || payPending() || overlayOpen()) return
    let stored = null
    try { stored = localStorage.getItem('dibs.bigSeen') } catch { /* private mode */ }
    const info = bigSheetFor({ version: appVersion, stored, onboarded, news: NEWS })
    // 1.4's sheet describes Friends; with no Friends server configured its first rows point at something the user
    // cannot find, so skip the sheet for 1.4 and save nothing, so it is tried again at the next launch.
    if (info && info.release === '1.4' && !friendsEnabled()) return
    if (info) { setBigSheet(info); return }
    // One-time 1.4 catch-up: show the 1.4 sheet to a phone that saved dibs.bigSeen='1.4' during the hour the Friends
    // URL was missing, now that Friends is configured and was never turned on (lib/bigUpdate.js catchUp14).
    let seen14b = null
    try { seen14b = localStorage.getItem('dibs.bigSeen14b') } catch { /* private mode */ }
    const catchUp = catchUp14({ stored, seen14b, friendsEnabled: friendsEnabled(), friendsState: friendsGetState(), onboarded, news: NEWS })
    if (catchUp) setBigSheet(catchUp)
  }, [ready, splashGone, isLab, intro, howTo, route.name, stamps, onboarded, revealReady, revealGift])

  // Rank reached sheet (lib/looks.js, components/LookParts.jsx): once when the user's rank goes up, AFTER any badge
  // stamp and level-up band, never over a Nimiq Pay request, the intro, Welcome back or the big-update sheet, and only
  // on a top-level screen (so it never covers a flow or the code screen). A first run on this build stores the current
  // rank silently (rankToAnnounce), so nobody gets a sheet for ranks already reached. Closing it marks the rank seen.
  useEffect(() => {
    if (!ready || !splashGone || !address || isLab) return
    if (intro || howTo || moment || bigSheet || backSheet || rankSheet || revealGift || !revealReady) return
    if (stamps.length || payPending() || overlayOpen() || blocks.current > 0) return
    if (!TAB_ROUTES.includes(route.name)) return
    let summ
    try { summ = xpSummary({ goals: listGoals(address), badges: getBadges() }) } catch { return }
    const rk = rankToAnnounce(summ.rank.id) // first run stores silently and returns null
    if (rk) setRankSheet({ rank: rk, level: summ.level })
  }, [ready, splashGone, address, isLab, intro, howTo, moment, bigSheet, backSheet, rankSheet, stamps, route, revealGift, revealReady])
  // New gift banner at a between-rank level (lib/giftBanners.js): the two banners that are not ranks (love 3, gamer 15)
  // have no rank sheet, so a one-time toast announces them on the next launch after the level is reached. First run of
  // this build seeds dibs.gbSeen silently, so nothing is announced retroactively. Waits for the same clear state as the
  // rank sheet, so it never lands behind the reveal or a sheet.
  const gbTried = useRef(false)
  useEffect(() => {
    if (gbTried.current || !ready || !splashGone || !address || isLab) return
    if (intro || howTo || moment || bigSheet || backSheet || rankSheet || revealGift || !revealReady) return
    if (stamps.length || payPending() || overlayOpen() || blocks.current > 0) return
    if (!TAB_ROUTES.includes(route.name)) return
    gbTried.current = true
    let lvl
    try { lvl = xpSummary({ goals: listGoals(address), badges: getBadges() }).level } catch { return }
    const b = gbToAnnounce(lvl)
    if (b) { toast(t('gb_new', { line: t(lineKey(b.id)) })); playTing() }
  }, [ready, splashGone, address, isLab, intro, howTo, moment, bigSheet, backSheet, rankSheet, stamps, route, revealGift, revealReady]) // eslint-disable-line react-hooks/exhaustive-deps
  const closeRank = useCallback(() => setRankSheet((s) => { if (s) markRankSeen(s.rank); return null }), [])

  // v1.10.3 "Reward moment": decide the launch landing once. The old Welcome back pop-up is gone (13b); the reward
  // moment still shows on a returning launch where the staking total grew, on Home. Made the moment the earned figure is
  // known (launchSnap) or 1.2 s after the launch settles. On a launch where the popup shows, the staking badge it carries
  // is pulled out of the band queue. The day is NOT marked here: the popup writes dibs.rewardMomentDay only when it
  // actually appears (so a What's new "Show me" that drops it marks nothing).
  useEffect(() => {
    if (landingDecided.current || !ready || !splashGone) return undefined
    if (isLab || route.name !== 'home' || !onboarded) { landingDecided.current = true; return undefined }
    const decide = (figureLate) => {
      if (landingDecided.current) return
      landingDecided.current = true
      const snap = launchSnapRef.current
      const show = Boolean(snap) && momentShouldShow({
        growth: snap.growth, inGoals: snap.inGoals, reliable: snap.reliable,
        firstVisit: earnedAtLaunch(addressRef.current) == null,
        today: localDay(), lastDay: momentLastDay(), off: momentOff(),
        onHome: route.name === 'home', lab: isLab, pending: blocks.current > 0 || payPending(), figureLate,
      })
      if (show) {
        setMoment({ growth: snap.growth, pool: snap.pool, badge: snap.growBadge })
        if (snap.growBadge) setStamps((q) => q.filter((id) => id !== snap.growBadge)) // fold the staking badge into the popup
      }
    }
    if (launchSnap) { decide(false); return undefined }
    const elapsed = performance.now() - (splashGoneAt.current ?? performance.now())
    const id = setTimeout(() => decide(true), Math.max(0, 1200 - elapsed))
    return () => clearTimeout(id)
  }, [ready, splashGone, isLab, route.name, onboarded, launchSnap]) // eslint-disable-line react-hooks/exhaustive-deps
  // The popup only ever lives on Home: if the route leaves Home before (or when) it closes, drop it for this launch (a
  // What's new "Show me" that navigates away, or the See rewards button). It never reappears later in the session.
  useEffect(() => { if (moment && route.name !== 'home') setMoment(null) }, [route.name, moment])

  // Android back button. The page keeps at most two browser entries: a base entry, plus a guard entry on top of it
  // whenever the app has somewhere to go back to. Back pops the guard; the app moves back one screen and puts the
  // guard back if needed. On Goals with nothing behind, there is no guard, so back leaves the app as usual.
  // history.state also carries the current screen, so a reload reopens it.
  const guarded = useRef(false)
  const ignorePop = useRef(false)
  const backRef = useRef(back)
  backRef.current = back
  const routeRef = useRef(route)
  routeRef.current = route
  useEffect(() => {
    if (!ready) return
    const h = window.history
    if (h.state?.dibs === 'guard') guarded.current = true // reloaded on a guard entry
    if (canGoBack && !guarded.current) { h.pushState({ dibs: 'guard', route }, ''); guarded.current = true }
    else if (!canGoBack && guarded.current) { ignorePop.current = true; guarded.current = false; h.back(); return }
    h.replaceState({ dibs: guarded.current ? 'guard' : 'base', route }, '')
  }, [ready, route, canGoBack])
  useEffect(() => {
    const onPop = () => {
      if (ignorePop.current) {
        ignorePop.current = false
        window.history.replaceState({ dibs: 'base', route: HOME }, '')
        return
      }
      guarded.current = false // the guard entry was just popped
      if (!backRef.current()) {
        // Blocked while a Nimiq Pay request is open: stay on this screen, guard again.
        if (blocks.current > 0) { window.history.pushState({ dibs: 'guard', route: routeRef.current }, ''); guarded.current = true }
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  toastRef.current = toast
  tRef.current = t
  // Instant Home (13b): while start() refreshes behind a snapshot, `refreshing` fades the snapshot numbers and disables
  // every money action; `snap` carries the display fallbacks (balance, fiat rate). Both are display only.
  const refreshing = instant && !ready
  const ctx = { t, lang, setLang, address, walletAddress, balance, refreshBalance, prices, demo: isDemo(), go, back, reset, toast, showHowTo, canGoBack, blockBack, isBlocked, shareBadge, shareMonth, shareRewards, refreshing, snap: homeSnap }

  // The launch splash leaves (blends, then fades) once the next screen is ready to show: the app is ready or it is a
  // first run (onboarding), both after the minimum. v2.1.4: it waits for `ready` even when a snapshot exists, so it stays
  // over Nimiq Pay's Connect sheet (no drop to the faded Home while the sheet is up) and Home is fresh behind it when it
  // leaves. v2.1.8: the minimum starts when connect() resolves (returning user, normal motion); a refused or failed
  // connect bypasses the minimum so the error / Try again screen comes up at once.
  const splashDone = (splashMin && (ready || (!onboarded && !isLab))) || Boolean(fatal)
  if (!splashGone) return <AppCtx.Provider value={ctx}><Splash done={splashDone} onGone={hideSplash} /></AppCtx.Provider>
  if (!onboarded && !isLab) return <AppCtx.Provider value={ctx}><Onboarding onDone={finishOnboarding} /></AppCtx.Provider>
  // A cold start shows the full error screen; an instant-Home launch keeps the faded snapshot and shows a notice (below).
  if (fatal && !instant) {
    return (
      <AppCtx.Provider value={ctx}>
        <div className="app"><div className="screen center" style={{ justifyContent: 'center' }}>
          <p className="sub">{t('noAccount')}</p>
          <p className="small">{fatal.message}</p>
          <button type="button" className="btn" onClick={start}>{t('retry')}</button>
        </div></div>
      </AppCtx.Provider>
    )
  }
  // A cold start waits on the splash until ready; instant Home renders now from the snapshot and refreshes behind it.
  if (!ready && !instant) {
    return <AppCtx.Provider value={ctx}><Splash /></AppCtx.Provider>
  }

  if (howTo && !isLab) return <AppCtx.Provider value={ctx}><Onboarding replay onDone={closeHowTo} /></AppCtx.Provider>

  const Screen = isLab ? Lab : SCREENS[route.name] || Home
  // Tab bar on the four top-level screens only, never on flows (Plan, Goal, Unlock, Redeem, Done) or the Lab.
  const tabs = !isLab && TAB_ROUTES.includes(route.name)
  return (
    <AppCtx.Provider value={ctx}>
      {/* Instant Home refresh (13b): a 4 px coral indeterminate bar at the very top while start() refreshes the snapshot. */}
      {refreshing && <div className="refresh-bar" aria-hidden="true"><span /></div>}
      {/* Refresh failed on an instant-Home launch: keep the faded snapshot, pin the existing error notice with a retry. */}
      {fatal && instant && (
        <div className="refresh-fail" role="alert">
          <span>{t('noAccount')}</span>
          <button type="button" className="btn small" onClick={start}>{t('retry')}</button>
        </div>
      )}
      {/* Reward moment (13b: the old Welcome back pop-up is gone): on Home, after the What's new sheet closes. */}
      {moment && !isLab && !bigSheet && route.name === 'home' && (
        <RewardMoment growth={moment.growth} pool={moment.pool} badge={moment.badge}
          onClose={() => { enqueueMoment('rewards_in', { amount: moment.growth }); setMoment(null) }} onSee={() => { setMoment(null); go('poolRewards') }} />
      )}
      {intro === 'steps' && !isLab && <HowItWorks onDone={endIntro} />}
      {/* First-run intro: Home is not mounted behind it, so it loads (with its own entrance) after "Got it". */}
      {intro && !isLab ? <div className="app intro-bg" aria-hidden="true" /> : (
        <div className={`app${tabs ? ' with-tabs' : ''}${refreshing ? ' refreshing' : ''}`}><Screen {...route.params} />{tabs && <TabBar current={route.name} />}<BadgeStamp id={stamps[0] || null} isBlocked={isBlocked} onDone={endStamp} />{toastText && <div className="toast" role="status" onClick={closeToast}><i aria-hidden="true">i</i><span className="toast-tx">{toastText}</span><button type="button" className="toast-x" aria-label={t('ob_close')} onClick={closeToast}><Icon name="close" size={20} stroke={2} /></button></div>}</div>
      )}
      <RestakeWatcher />
      {/* Back in stock banner (sold out + Notify me): a tap opens the goal if one watches it, else the brand sheet on
          that region; several at once open the catalogue. Never during onboarding or the Lab. */}
      {backBanner && !isLab && !intro && (
        <BackInStock items={backBanner}
          onTap={() => {
            const { route, params } = bannerTarget(backBanner)
            setBackBanner(null)
            go(route, params)
          }}
          onClose={() => setBackBanner(null)} />
      )}
      {backSheet && !isLab && <ProfileBackSheet onClose={() => setBackSheet(false)} />}
      {revealGift && !isLab && <GiftReveal gift={revealGift} onClose={closeReveal} />}
      {rankSheet && !isLab && <RankSheet level={rankSheet.level} rank={rankSheet.rank} onChoose={() => { closeRank(); go('myLook') }} onClose={closeRank} />}
      {bigSheet && !isLab && route.name === 'home' && <WhatsNewSheet release={bigSheet.release} entry={bigSheet.entry} since={bigSheet.since} onClose={() => endBig()} onGo={(r, focus) => endBig(() => go(r, focus ? { focus } : {}))} onSheet={(s) => endBig(() => openAppSheet(s))} onSeeAll={() => endBig(() => go('legal', { page: 'news' }))} />}
      {joinSheet && !isLab && <JoinBoardsSheet onClose={() => setJoinSheet(false)} />}
    </AppCtx.Provider>
  )
}
