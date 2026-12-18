// Lab: one button per check from the build plan. Open with #lab in the URL.
// Every call and its result goes into the log; Copy it and paste it in Discord.
import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { config, toLuna, toNim } from '../lib/config.js'
import { listAccountsWithBalance, connect, describeError, getBalanceNim, getBlockNumber, getStaker, readStaker, host, isDemo, payInvoice, signMessage, unlock, updateStaker } from '../lib/nimiq.js'
import { parseInvoice } from '../lib/invoice.js'
import { getPrices } from '../lib/price.js'
import { api } from '../lib/api.js'
import { releaseAtMs, releaseBlockOf } from '../lib/release.js'
import { CHECKED, checkedPool, sameAddress } from '../lib/pools.js'
import { catalogPreview, refreshCatalog } from '../lib/catalog.js'
import { RewardsScreen } from './PoolRewards.jsx'
import { SAMPLES, recapBundle, threeWeeksBundle } from '../lib/labRewardsSample.js'
import { setLabSample } from '../lib/labSample.js'
import { labYearSamples } from '../lib/labYearSample.js'
import { labYearOn, setLabYear } from '../lib/yearRecap.js'
import YearRecap from './YearRecap.jsx'
import Splash from './Splash.jsx'
import History from './History.jsx'
import Home from './Home.jsx'
import Done from './Done.jsx'
import RewardMoment from '../components/RewardMoment.jsx'
import StampMoment from '../components/StampMoment.jsx'
import { BRANDS } from '../lib/brands.js'
import { LabDibMoments } from '../components/DibMoment.jsx'
import { JoinBoardsSheet, ConfirmSheet, AmountConsentSheet, AddByCodeSheet, ProfileBackSheet } from '../components/FriendsParts.jsx'
import { RankSheet } from '../components/LookParts.jsx'
import { MilestoneLine } from '../components/Milestone.jsx'
import BadgeStamp from '../components/BadgeStamp.jsx'
import GiftReveal from '../components/GiftReveal.jsx'
import WeeklyPlan from '../components/WeeklyPlan.jsx'
import MeetDib from '../components/MeetDib.jsx'
import { ChallengeCard, MonthHomeLine } from '../components/QuestCard.jsx'
import { MONTHLY_TARGET, monthKey } from '../lib/monthly.js'
import { startUnlockBy } from '../lib/startBy.js'

// v1.11 Weekly plan card samples (Lab-only, in memory, no storage, no chain). Each builds a synthetic saving goal whose
// planOf() lands on the wanted state. start = now minus weekIdx weeks (mid-week), deadline = start + weeks; the deposits
// sum to covered weeks of the weekly amount (or the full target at 100 %).
const WP_WEEK = 7 * 864e5
function wpGoal({ weeks, weekIdx = 0, covered = 0, full = false, weeklyNim = 9440, deposits = 1 }) {
  const now = Date.now()
  const start = now - weekIdx * WP_WEEK - WP_WEEK / 2
  const targetNim = weeklyNim * weeks
  const saved = full ? targetNim : covered * weeklyNim
  const n = full ? Math.max(1, deposits) : (saved > 0 ? Math.max(1, deposits) : 0)
  const deps = []
  let left = saved
  for (let i = 0; i < n; i++) { const nim = i === n - 1 ? left : Math.round(saved / n); deps.push({ id: `wp${i}`, nim, at: new Date(start + i * WP_WEEK).toISOString() }); left -= nim }
  return { id: 'wp-lab', status: 'saving', targetNim, createdAt: new Date(start).toISOString(), deadline: new Date(start + weeks * WP_WEEK).toISOString(), deposits: deps, itemName: 'Steam gift card', itemDetail: '20 USD', region: 'USA' }
}
const WP_SAMPLES = [
  { label: '0 NIM (week 1, on track)', goal: wpGoal({ weeks: 10, weekIdx: 0, covered: 0 }) },
  { label: 'On track, 10 weeks', goal: wpGoal({ weeks: 10, weekIdx: 4, covered: 4, deposits: 4 }) },
  { label: 'Ahead', goal: wpGoal({ weeks: 10, weekIdx: 2, covered: 5, deposits: 3 }) },
  { label: '1 week to catch up', goal: wpGoal({ weeks: 10, weekIdx: 2, covered: 1 }) },
  { label: '3 weeks to catch up', goal: wpGoal({ weeks: 10, weekIdx: 4, covered: 1 }), canManage: true },
  { label: '100 %', goal: wpGoal({ weeks: 10, full: true, deposits: 10, weekIdx: 9 }) },
  { label: '1 week plan', goal: wpGoal({ weeks: 1, weekIdx: 0, covered: 0 }) },
  { label: '12 weeks (numbered)', goal: wpGoal({ weeks: 12, weekIdx: 5, covered: 5, deposits: 5 }) },
  { label: '13 weeks (bar)', goal: wpGoal({ weeks: 13, weekIdx: 5, covered: 5, deposits: 5 }) },
  { label: '26 weeks', goal: wpGoal({ weeks: 26, weekIdx: 10, covered: 10, deposits: 6 }) },
  { label: '6-digit weekly (123,456 NIM)', goal: wpGoal({ weeks: 10, weekIdx: 4, covered: 4, weeklyNim: 123456, deposits: 4 }) },
]

// v1.11.1 "Start unlocking by {date}" row samples (Lab-only, in memory). Each is a real saving goal whose date is
// `daysAway` local days from now, stored as a 'YYYY-MM-DD' deadline (as createGoal would). createAt sits a few weeks
// back so the weekly plan reads sensibly; deposits (nim + at) cover part, or all at 100 %, of the target.
const p2 = (n) => String(n).padStart(2, '0')
function ymdLocal(ms) { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` }
function sbGoal({ daysAway, weeks = 6, full = false, deposits = 3 }) {
  const now = Date.now()
  const weeklyNim = 9440
  const targetNim = weeklyNim * weeks
  const deadlineMs = now + daysAway * 864e5
  const startMs = deadlineMs - weeks * WP_WEEK // createdAt, so planOf has about `weeks` weeks to work with
  const saved = full ? targetNim : deposits * weeklyNim
  const n = saved > 0 ? Math.max(1, deposits) : 0
  const deps = []
  let left = saved
  for (let i = 0; i < n; i++) { const nim = i === n - 1 ? left : Math.round(saved / n); deps.push({ id: `sb${i}`, nim, at: new Date(startMs + i * WP_WEEK).toISOString() }); left -= nim }
  return { id: 'sb-lab', status: 'saving', targetNim, createdAt: new Date(startMs).toISOString(), deadline: ymdLocal(deadlineMs), deposits: deps, itemName: 'Steam gift card', itemDetail: '20 USD', region: 'USA' }
}
const SB_SAMPLES = [
  { label: 'by (date 10 days away)', goal: sbGoal({ daysAway: 10 }) },
  { label: 'today (date 2 days away)', goal: sbGoal({ daysAway: 2 }) },
  { label: 'passed (date 1 day away)', goal: sbGoal({ daysAway: 1 }) },
  { label: 'passed, after the date (-3 days)', goal: sbGoal({ daysAway: -3 }) },
  { label: '100 % still saving, 5 days away', goal: sbGoal({ daysAway: 5, full: true, deposits: 6 }) },
  { label: 'late buttons, 5 days away', goal: sbGoal({ daysAway: 5, weeks: 6, deposits: 0 }), canManage: true },
  { label: '26-week goal (no row)', goal: sbGoal({ daysAway: 182, weeks: 26, deposits: 4 }) },
]

// v1.11.8 "Order taking longer": the Done screen's slow / help notices. A synthetic redeemed goal whose payment.at
// sits `minsAgo` minutes back, so orderStage lands on 'slow' (2 min) or 'help' (30 min). In demo the real order
// resolves a code after 3 s, so these notices only show through the Lab (Done gets lab, never polls it). In memory.
function doneSlowGoal(minsAgo) {
  const now = Date.now()
  return {
    id: 'done-lab', status: 'redeemed', brandKey: 'steam', brandName: 'Steam',
    itemId: 'steam-usa', itemName: 'Steam gift card', itemDetail: '20 USD', region: 'USA', currency: 'USD',
    targetNim: 18880, createdAt: new Date(now - 8 * 864e5).toISOString(),
    deposits: [{ id: 'd0', nim: 18880, at: new Date(now - 8 * 864e5).toISOString() }],
    unlockSteps: [],
    payment: { orderId: 'LAB-ORDER-7F3A2', nim: 18880, at: new Date(now - minsAgo * 60_000).toISOString() },
  }
}
const DONE_SAMPLES = [
  { label: 'Order slow 2 min', lab: { goal: doneSlowGoal(2) } },
  { label: 'Order slow 30 min', lab: { goal: doneSlowGoal(30) } },
]

// v1.10.3 "Reward moment": sample popups, Lab-only. Each is the growth since the last visit, the pool name, and any
// staking badge folded in. preview skips the day write, so a Lab run never touches the real once-a-day gate.
const RM_SAMPLES = [
  { id: 'rm-300', label: 'Reward popup: 300 NIM saver (+0.12)', props: { growth: 0.12, pool: 'Garuda Pool', badge: null } },
  { id: 'rm-garuda', label: 'Reward popup: Garuda saver (+21)', props: { growth: 21, pool: 'Garuda Pool', badge: null } },
  { id: 'rm-orchard', label: 'Reward popup: just earned Orchard', props: { growth: 34, pool: 'Garuda Pool', badge: 'orchard' } },
  { id: 'rm-long', label: 'Reward popup: long pool name', props: { growth: 21, pool: 'nim.re Staking Pool', badge: null } },
]

// Dibs 2.0.2: the stamp moment with fake data (the real moment never fires in a Lab preview of Done). A got stamp, the
// collection numbers, and a set badge on one of the two samples. No real goal, no storage, nothing read or written.
const stampFake = (key, over = {}) => { const b = BRANDS.find((x) => x.key === key); return { key, brand: b, chip: b.chip, state: 'got', count: 1, date: '2026-12-18T00:00:00.000Z', pct: 0, gold: false, ...over } }
const STAMP_SAMPLES = [
  { id: 'stamp-badge', label: 'First card + set badge', view: { stamp: stampFake('steam'), neighbours: [], got: 1, total: 20, badge: 'player', brandName: 'Steam' } },
  { id: 'stamp-plain', label: 'Third brand, no badge', view: { stamp: stampFake('amazon'), neighbours: [stampFake('steam'), stampFake('xbox')], got: 3, total: 20, badge: null, brandName: 'Amazon' } },
]

// Dibs 2.0 part 3c: the "Meet Dib" item rendered inside the real What's new sheet frame (bigup), so it can be checked
// before the 2.0 sheet is defined in the release step. Lab-only; nothing is read or written.
function MeetDibSheet({ onClose }) {
  const { t } = useApp()
  return (
    <div className="sheet-bg bigup-bg" onClick={onClose}>
      <div className="sheet bigup" role="dialog" aria-modal="true" aria-label="Meet Dib" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" onClick={onClose} aria-hidden="true" />
        <MeetDib />
        <button type="button" className="btn bigup-ok" onClick={onClose}>{t('bigup_ok')}</button>
      </div>
    </div>
  )
}

export default function Lab() {
  const { address, walletAddress, t, lang } = useApp()
  const [sample, setSample] = useState(null) // v1.10 part 2b: a Rewards-page sample open, by index
  const [po3, setPo3] = useState(null) // v1.10 part 3: a real screen open with the Three weeks sample bundle
  const [rm, setRm] = useState(null) // v1.10.3: a reward-moment popup preview, by props
  const [stampLab, setStampLab] = useState(null) // 2.0.2: the stamp moment preview, by fake view
  const [doneLab, setDoneLab] = useState(null) // v1.11.8: the Done screen with a synthetic slow / help order
  const [meetDib, setMeetDib] = useState(false) // Dibs 2.0 part 3c: the Meet Dib item inside the What's new sheet frame
  const [p27, setP27] = useState(null) // Dibs 2.0 part 27b: the open sheet/moment preview, by key
  const [splashView, setSplashView] = useState(null) // Dibs 2.0 part 13a: the real Splash in a forced mode (preview)
  // Dibs 2.0 part 7a: the monthly challenge card and Home line, driven in memory (no storage, no chain). `fired` counts
  // how many times the reward would have been granted, to show it fires once as the count crosses 20.
  const [month, setMonth] = useState({ count: 12, next: false, fired: 0 })
  const setMonthCount = (n) => setMonth((m) => ({ ...m, count: n, next: false, fired: m.fired + (n >= 20 && m.count < 20 ? 1 : 0) }))
  useEffect(() => () => setLabSample(null), []) // clear the in-memory sample when the Lab leaves
  const [log, setLog] = useState([])
  const [invoice, setInvoice] = useState('')
  const [validator, setValidator] = useState(config.defaultValidator)
  const [nim, setNim] = useState('100')
  const [busy, setBusy] = useState(false)
  const [rpcUrl, setRpcUrl] = useState(config.rpcUrl)
  const [rpcMethod, setRpcMethod] = useState('getStakerByAddress')
  const [rpcParams, setRpcParams] = useState('["$ADDRESS"]')
  const [email, setEmail] = useState(() => { try { return localStorage.getItem('dibs.email') || '' } catch { return '' } })
  const [orderId, setOrderId] = useState(null)
  const [orderToken, setOrderToken] = useState(null)
  const [paidAt, setPaidAt] = useState(null)

  // Release figures for section 3, read from the chain. The Lab's Retire and Remove stay ungated on purpose
  // (they test the chain's own refusals), so it says plainly when a send will be refused.
  const [rel, setRel] = useState(null)
  const readRel = useCallback(async () => {
    try {
      const [st, block] = await Promise.all([readStaker(address), getBlockNumber()])
      const from = Number(st?.inactiveFrom)
      setRel({
        block: Number(block),
        inactive: toNim(st?.inactiveBalance ?? 0),
        retired: toNim(st?.retiredBalance ?? 0),
        releaseBlock: from > 0 && Number(st?.inactiveBalance) > 0 ? releaseBlockOf(from) : null,
      })
    } catch (e) { setRel({ error: describeError(e).message }) }
  }, [address])
  useEffect(() => { readRel() }, [readRel])

  // Section 5 status: the staker read for the switch-pool test, refreshed by its Read staker button and after every
  // action. Returns the raw staker so the Read staker step logs it untouched; throws on a failed read so step() logs it.
  const [poolSt, setPoolSt] = useState(null)
  const [newPool, setNewPool] = useState(CHECKED[0].address)
  const readPoolStaker = useCallback(async () => {
    const [st, block] = await Promise.all([readStaker(address), getBlockNumber()])
    const from = Number(st?.inactiveFrom)
    const inactiveLuna = Number(st?.inactiveBalance ?? 0)
    const deleg = st?.delegation ?? null
    setPoolSt({
      block: Number(block),
      delegation: deleg,
      poolName: checkedPool(deleg)?.name ?? null,
      active: toNim(st?.balance ?? st?.activeBalance ?? 0),
      inactive: toNim(inactiveLuna),
      retired: toNim(st?.retiredBalance ?? 0),
      inactiveFrom: from > 0 ? from : null,
      // Same release block as section 3 (releaseBlockOf), and the local time it is expected (releaseAtMs).
      releaseBlock: from > 0 && inactiveLuna > 0 ? releaseBlockOf(from) : null,
      releaseAt: from > 0 && inactiveLuna > 0 ? releaseAtMs(from, Number(block)) : null,
    })
    // Default the select to the first checked pool that is not the current delegation; never clobber a different choice.
    if (deleg) setNewPool((cur) => sameAddress(cur, deleg) ? (CHECKED.find((p) => !sameAddress(p.address, deleg)) || CHECKED[0]).address : cur)
    return st
  }, [address])
  useEffect(() => { readPoolStaker().catch(() => { /* shown by the Read staker button when it is pressed */ }) }, [readPoolStaker])

  // Section 4 addresses, read when the section renders: the app address, the stable wallet address
  // if it differs, and every address listAccountsWithBalance() shares.
  const [signAddr, setSignAddr] = useState(null)
  const readSignAddr = useCallback(async () => {
    try {
      const accounts = await listAccountsWithBalance()
      setSignAddr({ address, walletAddress, accounts: accounts.map((a) => a.address) })
    } catch (e) { setSignAddr({ error: describeError(e).message }) }
  }, [address, walletAddress])
  useEffect(() => { readSignAddr() }, [readSignAddr])

  const write = (label, data) =>
    setLog((l) => [...l, `[${new Date().toISOString().slice(11, 19)}] ${label}: ${typeof data === 'string' ? data : JSON.stringify(data)}`])

  // Section 6: items marked pending in server/catalog.json, shown on this phone only (dibs.catalogPreview), so they can
  // be tested before launch. Reloads the catalogue at once.
  const [preview, setPreview] = useState(catalogPreview)
  const togglePreview = async () => {
    const on = !preview
    try { if (on) localStorage.setItem('dibs.catalogPreview', '1'); else localStorage.removeItem('dibs.catalogPreview') } catch { /* storage blocked */ }
    setPreview(catalogPreview())
    const items = await refreshCatalog()
    write('Pending catalog', `${catalogPreview() ? 'on' : 'off'} · ${items.length} items loaded`)
  }

  // v1.11.1 part 3: force the Home holiday slide on any day by pretending today is 11 December (lib/season.js
  // labHolidayNow). This phone only; it drives both the slide and the Holidays bar its tap opens. Off = by date.
  const [hol, setHol] = useState(() => { try { return localStorage.getItem('dibs.labHoliday') === '1' } catch { return false } })
  const toggleHol = () => {
    const on = !hol
    try { if (on) localStorage.setItem('dibs.labHoliday', '1'); else localStorage.removeItem('dibs.labHoliday') } catch { /* storage blocked */ }
    setHol(on)
    write('Holiday slide', on ? 'forced on (11 Dec)' : 'off (by date)')
  }

  // v1.11.1 part 4b: "Your year with Dibs". The two samples are built once (in memory, sandboxed off storage); each button
  // opens the real YearRecap screen (preview, so it never writes dibs.yearSeen) with that sample's inputs. The toggle
  // forces the recap window open (dibs.labYear) so the Home card and Profile row show before 26 December.
  const [yearSamples, setYearSamples] = useState([])
  const [yrView, setYrView] = useState(null) // the YearRecap inputs of the open sample, or null
  useEffect(() => { setYearSamples(labYearSamples(Date.now())) }, [])
  const [labYear, setLabYearState] = useState(() => labYearOn())
  const toggleLabYear = () => {
    const on = !labYear
    setLabYear(on)
    setLabYearState(on)
    write('Year recap window', on ? 'forced open' : 'off (26 Dec to 15 Jan)')
  }

  const step = (label, fn) => async () => {
    setBusy(true)
    const t0 = performance.now()
    try {
      const res = await fn()
      write(`${label} OK (${Math.round(performance.now() - t0)} ms)`, res ?? 'done')
    } catch (e) {
      write(`${label} ERROR`, describeError(e))
    } finally {
      setBusy(false)
      readRel()
    }
  }

  // Section 5 actions refresh the status block after they settle (the handler is a step(), which already logged).
  const afterAction = (handler) => async () => { await handler(); await readPoolStaker().catch(() => {}) }

  const amount = () => Number(nim)

  // Hex of the UTF-8 bytes of the Button C message, so the hex sent is exact and logged untouched.
  const SIGN_C_TEXT = 'Dibs Friends test 2026-11-21 C'
  const signCHex = [...new TextEncoder().encode(SIGN_C_TEXT)].map((b) => b.toString(16).padStart(2, '0')).join('')

  // typeof and length of a returned field, and whether the string looks like hex or base64.
  const describeField = (v) => {
    if (typeof v !== 'string') return { type: typeof v, value: v }
    const looksHex = /^[0-9a-fA-F]+$/.test(v) && v.length % 2 === 0
    const looksBase64 = /^[A-Za-z0-9+/]+={0,2}$/.test(v)
    return { type: 'string', length: v.length, looksLike: looksHex ? 'hex' : looksBase64 ? 'base64' : 'neither' }
  }

  // Runs one sign call and returns the message, the full result untouched, and the field shapes.
  const runSign = async (message) => {
    const { provider } = await connect()
    if (typeof provider.sign !== 'function') return 'sign is not available in demo mode'
    const result = await signMessage(message)
    return { message, result, publicKey: describeField(result?.publicKey), signature: describeField(result?.signature) }
  }

  const checks = {
    env: step('Environment', async () => ({
      demo: isDemo(),
      network: host.network(),
      language: host.language(),
      fiat: host.fiat(),
      address,
      rpcUrl: config.rpcUrl || '(none)',
      validator: validator || '(none)',
      block: await getBlockNumber(),
      consensus: await connect().then(({ provider }) => provider.isConsensusEstablished?.()).catch(() => 'n/a'),
      rawBalance: await connect().then(({ provider }) => provider.getBalance(address)).catch((e) => 'error: ' + e.message),
      rawBalanceNoSpaces: await connect().then(({ provider }) => provider.getBalance(address.replace(/\s/g, ''))).catch((e) => 'error: ' + e.message),
      rawBalanceLegacy: await (window.nimiq?.getBalance ? window.nimiq.getBalance(address) : Promise.resolve('n/a')).catch((e) => 'error: ' + e.message),
      accounts: await listAccountsWithBalance().catch((e) => 'error: ' + e.message),
      balanceNim: await getBalanceNim(address),
    })),
    prices: step('Prices', () => getPrices()),
    parse: step('Parse invoice', async () => parseInvoice(invoice) || 'not a BOLT11 invoice with an amount'),
    order: step('Bitrefill invoice (Steam 5 USD)', async () => {
      try { localStorage.setItem('dibs.email', email) } catch { /* ignore */ }
      const o = await api.createOrder('steam-5', email.trim())
      setInvoice(o.invoice)
      setOrderId(o.orderId)
      setOrderToken(o.orderToken || null)
      return { orderId: o.orderId, sats: o.sats, usd: o.usd, expiresAt: o.expiresAt }
    }),
    pay: step('payLightningInvoice', async () => {
      const res = await payInvoice(invoice)
      setPaidAt(Date.now())
      return res
    }),
    status: step('Bitrefill order status', async () => {
      const o = await api.order(orderId, orderToken)
      return { ...o, secondsSincePay: paidAt ? Math.round((Date.now() - paidAt) / 1000) : null }
    }),
    staker: step('Read staker (RPC getStakerByAddress)', () => readStaker(address)),
    rpc: step('Raw RPC', async () => {
      const { provider } = await connect()
      if (rpcUrl.trim()) provider.setRPCUrl(rpcUrl.trim())
      const params = rpcParams.trim() ? JSON.parse(rpcParams.replace('$ADDRESS', address)) : []
      return provider.request({ method: rpcMethod.trim(), params })
    }),
    newStaker: step('sendNewStakerTransaction', async () => {
      const { provider } = await connect()
      return provider.sendNewStakerTransaction({ delegation: validator.trim(), value: toLuna(amount()) })
    }),
    addStake: step('sendStakeTransaction', async () => {
      const { provider } = await connect()
      return provider.sendStakeTransaction({ value: toLuna(amount()) })
    }),
    deactivate: step('sendSetActiveStakeTransaction (active minus amount)', async () => {
      const st = await getStaker(address)
      const active = st?.balance ?? st?.activeBalance
      if (active == null) throw new Error('Need a staker read first (RPC) to know the active balance')
      return unlock.deactivate(Math.max(0, toNim(active) - amount()))
    }),
    retire: step('sendRetireStakeTransaction', () => unlock.retire(amount())),
    remove: step('sendRemoveStakeTransaction', () => unlock.remove(amount())),
    signA: step('Sign text', () => runSign('Dibs Friends test 2026-11-21 A')),
    signB: step('Sign same text again', () => runSign('Dibs Friends test 2026-11-21 A')),
    signC: step('Sign hex', () => runSign({ message: signCHex, isHex: true })),
    poolRead: step('Switch pool: read staker', () => readPoolStaker()),
    poolSwitchKeep: step('Switch now (keep earning)', async () => {
      const args = { newDelegation: newPool, reactivateAllStake: true }
      write('updateStaker args', args)
      return updateStaker(args)
    }),
    poolSwitchNoReact: step('Switch now (do not reactivate)', async () => {
      const args = { newDelegation: newPool, reactivateAllStake: false }
      write('updateStaker args', args)
      return updateStaker(args)
    }),
    poolStopAll: step('Stop staking all (newActiveBalance 0)', async () => {
      write('setActiveStake args', { newActiveBalanceLuna: 0 })
      return unlock.deactivate(0)
    }),
    poolStakeAll: step('Stake all again (newActiveBalance active + inactive)', async () => {
      const st = await getStaker(address)
      if (!st) throw new Error('Need a staker read first (RPC) to know the balances')
      const activeLuna = Number(st.balance ?? st.activeBalance ?? 0)
      const inactiveLuna = Number(st.inactiveBalance ?? 0)
      write('setActiveStake args', { newActiveBalanceLuna: activeLuna + inactiveLuna })
      return unlock.deactivate(toNim(activeLuna + inactiveLuna))
    }),
  }

  const copy = () => navigator.clipboard?.writeText(log.join('\n'))

  // Demo only: wipes the fake wallet and every goal stored by Dibs in this browser.
  const resetDemo = () => {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('dibs.')).forEach((k) => localStorage.removeItem(k))
    } catch { /* storage blocked */ }
    location.hash = ''
    location.reload()
  }

  // v1.10 part 2b: a Rewards-page sample takes over the Lab (Lab-only, no storage, no chain). Back returns to the picker.
  if (sample != null && SAMPLES[sample]) {
    return <RewardsScreen view={SAMPLES[sample].build(Date.now())} t={t} lang={lang} onBack={() => setSample(null)} />
  }
  // v1.11.8: the real Done screen with a synthetic slow / help order (lab, never polled). Back returns to the Lab.
  if (doneLab) {
    return (
      <>
        <div style={{ padding: 8 }}><button type="button" className="btn small ghost" onClick={() => setDoneLab(null)}>← Back to Lab</button></div>
        <Done goalId={doneLab.goal.id} lab={doneLab} />
      </>
    )
  }
  // v1.11.1 part 4b: the real YearRecap screen with a sample's inputs (preview: no dibs.yearSeen write).
  if (yrView) return <YearRecap inputs={yrView} onClose={() => setYrView(null)} />
  // Dibs 2.0 part 13a: the real Splash in a forced mode. preview overrides the clock, so it never exits; Back returns.
  if (splashView) {
    return (
      <>
        <div style={{ position: 'fixed', top: 'calc(8px + env(safe-area-inset-top, 0px))', left: 8, zIndex: 10 }}>
          <button type="button" className="btn small ghost" onClick={() => setSplashView(null)}>← Back to Lab</button>
        </div>
        <Splash preview={splashView} />
      </>
    )
  }
  // v1.10 part 3: a real screen (History / Home) with the Three weeks sample. labSample() is set before render.
  if (po3 === 'home') return <Home />
  if (po3) return <History focus={po3 === 'historyRw' ? 'rewards' : undefined} />
  const openPo3 = (key) => { setLabSample(threeWeeksBundle(Date.now())); setPo3(key) }
  // v1.10.2 part 2: the weekly recap's pool line, on the real Home, with a controlled last-week log. Lab-only, in memory.
  const openRecap = (kind) => { setLabSample(recapBundle(Date.now(), kind)); setPo3('home') }

  return (
    <main className="screen lab">
      <h2 className="title">Lab</h2>
      <p className="small">Checks 1 to 3 from the build plan. Use small amounts. Network: {host.network()}</p>

      <section className="card">
        <h2>Splash modes</h2>
        <p className="small">Dibs 2.0 part 13a: the real Splash in each look. Back returns to the Lab; the preview never exits.</p>
        <div className="row-wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {[
            { label: 'Normal', v: { night: false, holiday: false } },
            { label: 'Holiday', v: { night: false, holiday: true } },
            { label: 'Night', v: { night: true, holiday: false } },
            { label: 'Holiday night', v: { night: true, holiday: true } },
            { label: 'Reduced motion', v: { night: false, holiday: false, reduced: true } },
          ].map((m) => (
            <button type="button" key={m.label} className="btn small ghost" onClick={() => setSplashView(m.v)}>{m.label}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Weekly plan card (samples)</h2>
        <p className="small">v1.11: the Weekly plan card on Goal details, in every state. Lab-only, in memory; nothing is read or written.</p>
      </section>
      {WP_SAMPLES.map((s) => (
        <div key={s.label} className="wp-sample">
          <p className="small" style={{ marginBottom: 8 }}>{s.label}</p>
          <WeeklyPlan goal={s.goal} canManage={Boolean(s.canManage)} onMove={() => {}} onWithdraw={() => {}} onDelete={() => {}} />
        </div>
      ))}

      <section className="card">
        <h2>Start unlocking by (samples)</h2>
        <p className="small">v1.11.1 the "Start unlocking by {'{date}'}" row on the Weekly plan card, by / today / passed, at 100 %, with the late buttons, and a long goal with no row. Lab-only, in memory.</p>
      </section>
      {SB_SAMPLES.map((s) => (
        <div key={s.label} className="wp-sample">
          <p className="small" style={{ marginBottom: 8 }}>{s.label}</p>
          <WeeklyPlan goal={s.goal} canManage={Boolean(s.canManage)} startUnlockBy={startUnlockBy(s.goal)} onMove={() => {}} onWithdraw={() => {}} onDelete={() => {}} />
        </div>
      ))}

      <section className="card">
        <h2>Rewards page (samples)</h2>
        <p className="small">v1.10 "Your rewards": open the Rewards page with sample data, in every state. Lab-only; nothing is read or written.</p>
        <div className="btns" style={{ flexWrap: 'wrap' }}>
          {SAMPLES.map((s, i) => (
            <button type="button" key={s.id} className="btn small ghost" onClick={() => setSample(i)}>{i + 1}. {s.label}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Order taking longer (Done)</h2>
        <p className="small">v1.11.8: the Done screen when a shop is slow. "slow" from 2 min (wait notice), "help" from 30 min (info notice with the order id and the email). Lab-only, in memory; the synthetic order is never polled.</p>
        <div className="btns" style={{ flexWrap: 'wrap' }}>
          {DONE_SAMPLES.map((s) => (
            <button type="button" key={s.label} className="btn small ghost" onClick={() => setDoneLab(s.lab)}>{s.label}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Reward moment (popup)</h2>
        <p className="small">v1.10.3: the once-a-day reward popup, in each state. Lab-only; the day is not marked and nothing is read or written.</p>
        <div className="btns" style={{ flexWrap: 'wrap' }}>
          {RM_SAMPLES.map((s) => (
            <button type="button" key={s.id} className="btn small ghost" onClick={() => setRm(s.props)}>{s.label}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Stamp moment (2.0.2)</h2>
        <p className="small">The "New stamp" pop-up shown over the code screen, once per brand, the first time a card from that brand is received. Reward-popup style. Lab-only fake data; the real one never fires in a Done preview.</p>
        <div className="btns" style={{ flexWrap: 'wrap' }}>
          {STAMP_SAMPLES.map((s) => (
            <button type="button" key={s.id} className="btn small ghost" onClick={() => setStampLab(s.view)}>{s.label}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Dib moments (2.0 part 4c)</h2>
        <p className="small">Each button makes Dib react as he would on Home: the pose pops, the bubble switches for 2.5 s, and the voice plays when Sound is on (text only until the voice files land). Display only, no queue, no once-per-goal gate.</p>
        <LabDibMoments />
      </section>

      <section className="card">
        <h2>Meet Dib (2.0 sheet item)</h2>
        <p className="small">Dibs 2.0 part 3c: the Meet Dib item inside the What's new sheet frame. Dib waves and the screen 1 voice plays once (Sound rules, speaker badge, autoplay pulse). Not shown in the app yet.</p>
        <div className="btns" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn small ghost" onClick={() => setMeetDib(true)}>Meet Dib</button>
        </div>
      </section>

      <section className="card">
        <h2>Monthly challenge (2.0 part 7a)</h2>
        <p className="small">The challenge card and the Home month line, driven in memory. Set the count, or jump to the 1st of next month (back to 0, last month's badge kept in the grid). The reward fires once as the count crosses 20. Lab-only; nothing is read or written, no NIM, no badge recorded.</p>
        <div className="btns" style={{ flexWrap: 'wrap' }}>
          {[0, 12, 19, 20].map((n) => (
            <button type="button" key={n} className="btn small ghost" onClick={() => setMonthCount(n)}>Count {n}</button>
          ))}
          <button type="button" className="btn small ghost" onClick={() => setMonth((m) => ({ ...m, next: !m.next }))}>{month.next ? 'This month' : '1st of next month'}</button>
        </div>
        {(() => {
          const now = new Date()
          const nextKey = monthKey(new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime())
          const done = !month.next && month.count >= MONTHLY_TARGET
          const view = month.next
            ? { key: nextKey, count: 0, target: MONTHLY_TARGET, done: false, rewarded: false }
            : { key: monthKey(now.getTime()), count: month.count, target: MONTHLY_TARGET, done, rewarded: done }
          return (
            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <ChallengeCard view={view} />
              <div className="quest-strip2" style={{ cursor: 'default' }}>
                <span className="qs2-tile" aria-hidden="true">★</span>
                <span className="qs2-tx"><b>Home line</b><MonthHomeLine view={view} /></span>
              </div>
              <p className="small">Reward fired: {month.fired} time(s). Reopening or 21+ does not repeat it.</p>
            </div>
          )
        })()}
      </section>

      <section className="card">
        <h2>Rewards in context (samples)</h2>
        <p className="small">v1.10 part 3: History, Home and a goal screen with the Three weeks sample. Lab-only, in memory.</p>
        <div className="btns" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn small ghost" onClick={() => openPo3('history')}>History (All)</button>
          <button type="button" className="btn small ghost" onClick={() => openPo3('historyRw')}>History (Rewards)</button>
          <button type="button" className="btn small ghost" onClick={() => openPo3('home')}>Home</button>
        </div>
      </section>

      <section className="card">
        <h2>Weekly recap pool line (samples)</h2>
        <p className="small">v1.10.2 part 2: the Home recap with a controlled last-week log. Lab-only, in memory.</p>
        <div className="btns" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn small ghost" onClick={() => openRecap('covered')}>Recap: covered</button>
          <button type="button" className="btn small ghost" onClick={() => openRecap('since')}>Recap: since Thursday</button>
          <button type="button" className="btn small ghost" onClick={() => openRecap('drop')}>Recap: with a drop</button>
        </div>
      </section>

      <section className="card">
        <h2>0. Environment</h2>
        <div className="btns">
          <button type="button" className="btn small" disabled={busy} onClick={checks.env}>Read environment</button>
          <button type="button" className="btn small ghost" disabled={busy} onClick={checks.prices}>Prices</button>
          {isDemo() && (
            <button type="button" className="btn small ghost" onClick={resetDemo}>Reset demo data</button>
          )}
        </div>
      </section>

      <section className="card">
        <h2>1. Lightning payment</h2>
        <p className="small">Paste a fixed-amount invoice for the same network (mainnet invoice on mainnet). Start around 1 USD. Note how long the swap takes and which asset Nimiq Pay offers.</p>
        <label className="small" htmlFor="labmail">Email for the Bitrefill receipt</label>
        <input id="labmail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <div className="btns">
          <button type="button" className="btn small ghost" disabled={busy || !email} onClick={checks.order}>Get Bitrefill invoice</button>
        </div>
        <textarea className="invoice" value={invoice} onChange={(e) => setInvoice(e.target.value)} placeholder="lnbc…" />
        <div className="btns">
          <button type="button" className="btn small ghost" disabled={busy} onClick={checks.parse}>Parse</button>
          <button type="button" className="btn small" disabled={busy || !invoice} onClick={checks.pay}>Pay invoice</button>
          <button type="button" className="btn small ghost" disabled={busy || !orderId} onClick={checks.status}>Order status</button>
        </div>
      </section>

      <section className="card">
        <h2>2. Staking</h2>
        <label className="small" htmlFor="val">Validator address</label>
        <input id="val" value={validator} onChange={(e) => setValidator(e.target.value)} placeholder="NQ.." />
        <label className="small" htmlFor="nim">Amount (NIM)</label>
        <input id="nim" inputMode="numeric" value={nim} onChange={(e) => setNim(e.target.value)} />
        <div className="btns">
          <button type="button" className="btn small ghost" disabled={busy} onClick={checks.staker}>Read staker</button>
          <button type="button" className="btn small" disabled={busy || !validator} onClick={checks.newStaker}>New staker</button>
          <button type="button" className="btn small" disabled={busy} onClick={checks.addStake}>Add stake</button>
        </div>
      </section>

      <section className="card">
        <h2>2b. Raw RPC</h2>
        <p className="small">Find the method names and the staker fields. $ADDRESS is replaced by your address.</p>
        <input aria-label="RPC URL" value={rpcUrl} onChange={(e) => setRpcUrl(e.target.value)} placeholder="https://… (Nimiq JSON-RPC)" />
        <input aria-label="Method" value={rpcMethod} onChange={(e) => setRpcMethod(e.target.value)} />
        <input aria-label="Params (JSON)" value={rpcParams} onChange={(e) => setRpcParams(e.target.value)} />
        <div className="btns">
          <button type="button" className="btn small ghost" disabled={busy || !rpcMethod} onClick={checks.rpc}>Call</button>
        </div>
      </section>

      <section className="card">
        <h2>3. Unlock sequence</h2>
        <p className="small">Run in order with the amount above. If a step is refused, note the error and the block height, then retry later to measure the wait.</p>
        {rel?.error && <p className="small">Release: could not read the chain ({rel.error})</p>}
        {rel && !rel.error && (
          <p className="small">
            Current block {rel.block.toLocaleString('en')} · release block {rel.releaseBlock != null ? rel.releaseBlock.toLocaleString('en') : 'none (nothing inactive)'}
            {' '}· inactive {rel.inactive} NIM · retired {rel.retired} NIM
          </p>
        )}
        {rel?.releaseBlock != null && rel.block < rel.releaseBlock && (
          <p className="small" style={{ color: '#B42318', fontWeight: 600 }}>
            Not released yet: this will be refused ({(rel.releaseBlock - rel.block).toLocaleString('en')} blocks to go)
          </p>
        )}
        <div className="btns" style={{ marginBottom: 8 }}>
          <button type="button" className="btn small ghost" disabled={busy} onClick={readRel}>Read release</button>
        </div>
        <div className="btns">
          <button type="button" className="btn small" disabled={busy} onClick={checks.deactivate}>1. Deactivate</button>
          <button type="button" className="btn small" disabled={busy} onClick={checks.retire}>2. Retire</button>
          <button type="button" className="btn small" disabled={busy} onClick={checks.remove}>3. Remove</button>
        </div>
      </section>

      <section className="card">
        <h2>4. Sign a message</h2>
        <p className="small">Signs a short text with the wallet, to prepare Friends. Nothing moves. Nimiq Pay asks to confirm each signature.</p>
        {signAddr?.error && <p className="small">Addresses: could not read ({signAddr.error})</p>}
        {signAddr && !signAddr.error && (
          <p className="small">
            App address {signAddr.address || '(none)'}
            {signAddr.walletAddress && signAddr.walletAddress !== signAddr.address ? ` · wallet ${signAddr.walletAddress}` : ''}
            {' '}· accounts {signAddr.accounts.length ? signAddr.accounts.join(', ') : '(none)'}
          </p>
        )}
        <div className="btns">
          <button type="button" className="btn small" disabled={busy} onClick={checks.signA}>Sign text</button>
          <button type="button" className="btn small" disabled={busy} onClick={checks.signB}>Sign same text again</button>
          <button type="button" className="btn small" disabled={busy} onClick={checks.signC}>Sign hex</button>
        </div>
      </section>

      <section className="card">
        <h2>5. Switch pool (update staker)</h2>
        <p className="small">Change the staker's delegation to another checked pool. Reads the staker first; the switch sends sendUpdateStakerTransaction. Not available in demo mode.</p>
        {poolSt && (
          <p className="small">
            Block {poolSt.block.toLocaleString('en')} · delegation {poolSt.delegation || '(none)'}{poolSt.poolName ? ` (${poolSt.poolName})` : ''}
            {' '}· active {poolSt.active} NIM · inactive {poolSt.inactive} NIM · retired {poolSt.retired} NIM
            {poolSt.inactiveFrom ? ` · inactiveFrom ${poolSt.inactiveFrom.toLocaleString('en')}` : ''}
            {poolSt.releaseBlock != null && ` · release block ${poolSt.releaseBlock.toLocaleString('en')} · expected ${new Date(poolSt.releaseAt).toLocaleString()}`}
          </p>
        )}
        <label className="small" htmlFor="newpool">New pool</label>
        <select id="newpool" value={newPool} onChange={(e) => setNewPool(e.target.value)}>
          {CHECKED.map((p) => <option key={p.address} value={p.address}>{p.name} — {p.address}</option>)}
        </select>
        <div className="btns" style={{ marginBottom: 8 }}>
          <button type="button" className="btn small ghost" disabled={busy} onClick={checks.poolRead}>Read staker</button>
        </div>
        <div className="btns">
          <button type="button" className="btn small" disabled={busy} onClick={afterAction(checks.poolSwitchKeep)}>Switch now (keep earning)</button>
          <button type="button" className="btn small" disabled={busy} onClick={afterAction(checks.poolSwitchNoReact)}>Switch now (do not reactivate)</button>
          <button type="button" className="btn small" disabled={busy} onClick={afterAction(checks.poolStopAll)}>Stop staking all</button>
          <button type="button" className="btn small" disabled={busy} onClick={afterAction(checks.poolStakeAll)}>Stake all again</button>
        </div>
        <p className="small">Test account only. A refusal is a useful answer: copy the log.</p>
      </section>

      <section className="card">
        <h2>6. Pending catalog</h2>
        <div className="row">
          <span className="small">Show pending catalog items</span>
          <button type="button" role="switch" aria-checked={preview} aria-label="Show pending catalog items" className={`switch${preview ? ' on' : ''}`} onClick={togglePreview}><i /></button>
        </div>
        <p className="small">This phone only. Items marked pending on the server join the catalogue (?preview=1) so a test purchase can be made before launch.</p>
      </section>

      <section className="card">
        <h2>Year recap (samples)</h2>
        <p className="small">v1.11.1 "Your year with Dibs": open the real recap screen with sample data, for a full year and a thin year. Lab-only, in memory; preview, so dibs.yearSeen is not written.</p>
        <div className="row">
          <span className="small">Force the recap window open</span>
          <button type="button" role="switch" aria-checked={labYear} aria-label="Force the recap window open" className={`switch${labYear ? ' on' : ''}`} onClick={toggleLabYear}><i /></button>
        </div>
        <p className="small">This phone only. The recap window is 26 December to 15 January; forcing it open lets the Home card and Profile row show on any day.</p>
        <div className="btns" style={{ flexWrap: 'wrap' }}>
          {yearSamples.map((s) => (
            <button type="button" key={s.id} className="btn small ghost" onClick={() => setYrView(s.inputs)}>{s.label}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>7. Holiday slide</h2>
        <div className="row">
          <span className="small">Force the holiday slide (11 Dec)</span>
          <button type="button" role="switch" aria-checked={hol} aria-label="Force the holiday slide" className={`switch${hol ? ' on' : ''}`} onClick={toggleHol}><i /></button>
        </div>
        <p className="small">This phone only. The holiday slide comes first in the Home carousel and its tap opens the catalogue with the Holidays bar, any day of the year. It shows by date from 11 to 24 December without this.</p>
      </section>

      <section className="card">
        <h2>27b. Sheets and moments (2.0)</h2>
        <p className="small">Preview the part 27b sheets and moments. Fake data only; the gift code is a fake string and never a real code.</p>
        <div className="btns" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn small ghost" onClick={() => setP27('join')}>Join boards</button>
          <button type="button" className="btn small ghost" onClick={() => setP27('confirm')}>Confirm</button>
          <button type="button" className="btn small ghost" onClick={() => setP27('confirmDanger')}>Confirm (danger)</button>
          <button type="button" className="btn small ghost" onClick={() => setP27('amount')}>Amount consent</button>
          <button type="button" className="btn small ghost" onClick={() => setP27('addcode')}>Add by code</button>
          <button type="button" className="btn small ghost" onClick={() => setP27('back')}>Profile back</button>
          <button type="button" className="btn small ghost" onClick={() => setP27('rank')}>Rank-up</button>
          <button type="button" className="btn small ghost" onClick={() => setP27('badge')}>Badge stamp</button>
          <button type="button" className="btn small ghost" onClick={() => setP27('gift')}>Gift reveal</button>
        </div>
        <div className="p27-mile">
          <MilestoneLine milestone={25} />
          <MilestoneLine milestone={75} />
        </div>
      </section>

      <section className="card">
        <div className="row"><h2>Log</h2><span /></div>
        <div className="log" aria-live="polite">{log.length ? log.join('\n') : 'No results yet.'}</div>
        <div className="btns">
          <button type="button" className="btn small" onClick={copy} disabled={!log.length}>Copy log</button>
          <button type="button" className="btn small ghost" onClick={() => setLog([])}>Clear</button>
          <a className="btn small ghost" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }} href="#">Back to app</a>
        </div>
      </section>
      {rm && <RewardMoment growth={rm.growth} pool={rm.pool} badge={rm.badge} preview onClose={() => setRm(null)} onSee={() => setRm(null)} />}
      {stampLab && <StampMoment {...stampLab} onSee={() => setStampLab(null)} onClose={() => setStampLab(null)} />}
      {meetDib && <MeetDibSheet onClose={() => setMeetDib(false)} />}
      {p27 === 'join' && <JoinBoardsSheet onClose={() => setP27(null)} />}
      {p27 === 'confirm' && <ConfirmSheet title="Keep this on?" body="You can turn it off any time." confirmLabel="Keep it on" cancelLabel="Not now" onConfirm={async () => {}} onClose={() => setP27(null)} />}
      {p27 === 'confirmDanger' && <ConfirmSheet title="Remove Mia?" body="They will drop off your boards." confirmLabel="Remove" cancelLabel="Keep" danger onConfirm={async () => {}} onClose={() => setP27(null)} />}
      {p27 === 'amount' && <AmountConsentSheet itemKey="totals" value="everyone" onConfirm={() => setP27(null)} onClose={() => setP27(null)} />}
      {p27 === 'addcode' && <AddByCodeSheet onClose={() => setP27(null)} />}
      {p27 === 'back' && <ProfileBackSheet onClose={() => setP27(null)} />}
      {p27 === 'rank' && <RankSheet level={20} rank="collector" onChoose={() => setP27(null)} onClose={() => setP27(null)} />}
      {p27 === 'badge' && <BadgeStamp id="first" isBlocked={() => false} onDone={() => setP27(null)} />}
      {p27 === 'gift' && <GiftReveal gift={{ kind: 'direct', from: { name: 'Mia' }, brandKey: 'spotify', value: '20 EUR', message: 'For you, enjoy.', box: {} }} labRed={{ code: 'FAKE-DEMO-1234' }} onClose={() => setP27(null)} />}
    </main>
  )
}
