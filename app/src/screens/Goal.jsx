import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp, useBlockBack } from '../App.jsx'
import { detailText, itemLabel, itemName, keepTail, localName } from '../lib/itemName.js'
import { BrandLogo, Header, Icon, Notice, Stamp, useFiat } from '../components/ui.jsx'
import WeeklyPlan from '../components/WeeklyPlan.jsx'
import { fmtFiatValue } from '../lib/fiatValue.js'
import { classify, lastLogText } from '../lib/errors.js'
import { canManageGoal } from '../lib/manage.js'
import { getGoal, listGoals, openGoalFor, progress, savedNim, stakerFlag, unlockRunning, updateGoal } from '../lib/goals.js'
import { giftOf, clearGift } from '../lib/gifts.js'
import { OccasionPill } from '../components/OccasionArt.jsx'
import { markDailyOpen } from '../lib/quests.js'
import { planOf, poolName, shortAddress } from '../lib/pace.js'
import { startUnlockBy } from '../lib/startBy.js'
import { goalBrand, PaceLine } from './Home.jsx'
import { MIN_NEW_STAKER_NIM } from '../lib/config.js'
import { firstStartNim } from '../lib/firstStart.js'
import { readStaker, stakeNim } from '../lib/nimiq.js'
import { PoolRow } from '../components/PoolPicker.jsx'
import { loadPools } from '../lib/poolsApi.js'
import { DEFAULT_POOL, getChoice, rememberPool, sameAddress, setChoice } from '../lib/pools.js'
import { confirmPending, expired, pending, stakedLuna, startPending, waitForDeposit } from '../lib/deposit.js'
import { isRestake } from '../lib/restake.js'
import { copyText } from '../lib/clipboard.js'
import { audioContext, playDeposit, playTick } from '../lib/sound.js'
import { depositMoments, enqueueMoment } from '../lib/dibMoments.js'
import { weekStart } from '../lib/xp.js'
import GoalRing from '../components/GoalRing.jsx'
import Num from '../components/Num.jsx'
import { fmtDate, fmtEarned, fmtNim, fmtPct, fmtUsd, weeksUntil } from '../lib/format.js'
import { addPreview, caretAfterDigits, cleanDigits, digitsBefore, formatAmount } from '../lib/addPreview.js'
import { findItem } from '../lib/catalog.js'
import { useCatalogReady } from '../lib/useCatalog.js'
import { depositFieldFlags } from '../lib/depositField.js'
import { DeleteSheet, GiftPickerSheet, ManageSheet, MoveSheet } from './GoalManage.jsx'
import { useCountUp } from '../lib/useCountUp.js'
import { useDuplicateText } from '../components/useDuplicateText.js'
import { CardFlip, GiftFace, useCardFlip } from '../components/CardFlip.jsx'
import { ChunkyCard, ChunkyButton, MilestonePath } from '../components/chunky.jsx'
import { DibRow } from '../components/GoalDib.jsx'
import { ChipSwitchCard, ChipWaitCard } from '../components/Chip.jsx'
import { ThanksSheet, TogetherSheet, ThanksPill } from '../components/Together.jsx'
import { isThanked, isThxHidden, togetherShown, markTogetherShown, liveContributors } from '../lib/together.js'
import { FriendAvatar } from '../components/Avatar.jsx'
import { chipEligible, getInbox, pctOf } from '../lib/chipIn.js'
import { enabled as friendsEnabled, isOn as friendsIsOn, friendInfo } from '../lib/friends.js'
import { CardIssue } from '../components/CardIssue.jsx'
import { goalCardIssue, payLockedFor, readyReturnPatch } from '../lib/availability.js'
import { goalVersion } from '../lib/version.js'
import { stakeSummary } from '../lib/earned.js'
import { track } from '../lib/stats.js'
import { txHash } from '../lib/history.js'
import { useGoalMilestone } from '../components/Milestone.jsx'
import { GoalDot, GoalStatus } from '../components/GoalStatus.jsx'
import { getUnlockState, settleGoal } from '../lib/unlockFlow.js'
import { resumeBanner } from '../lib/resumeBanner.js'
import { unlockSteppedThisSession } from '../lib/unlockSession.js'
import { readyTimeText } from '../components/ReleaseClock.jsx'
import { SwitchPausedNotice, useSwitchGate } from '../components/SwitchPool.jsx'
import { ReadyBox, useReady } from '../components/ReadyState.jsx'
import { CardTodayBlock } from '../components/CardToday.jsx'
import { GoalWeekCard } from '../components/InsightsParts.jsx'
import DidYouKnow from '../components/DidYouKnow.jsx'

const parseNim = (v) => Math.floor(Number(String(v).replace(/[^\d.]/g, ''))) || 0

// The pay lock Redeem keeps while a payment's outcome is unknown. Read only.
// "A new goal" opens the Move sheet once, not again when this screen is revisited.
const movesOpened = new Set()
// The welcome-back banner (E11), closed with its ×, stays down for that goal for this launch (session, not storage).
const resumeDismissed = new Set()




// mode: 'details' (hero, pace band, About this card, history) or 'add' (amount and the Add button).
// Without a mode: a new goal (created) opens on Add, anything else on Details.
export default function Goal({ goalId, created, amount: preset, moveFrom = null, mode: modeParam, topUp = false, from = null, chipHash = null }) {
  const { t, lang, address, balance, refreshBalance, back, canGoBack, go, reset, toast, refreshing } = useApp()
  // Switch pool (v1.9): paused read from the chain (moving, ready and recovery all pause), so recovery pauses too.
  const gate = useSwitchGate(address)
  const [goal, setGoal] = useState(() => getGoal(address, goalId))
  const [hasStaker, setHasStaker] = useState(() => stakerFlag.get(address))
  const [stakerKnown, setStakerKnown] = useState(false) // true once the readStaker effect has answered (staker or none); stays false while pending or on a failed read
  const [pools, setPools] = useState(null) // the pickable pool list on a first deposit, null while loading or on failure
  const [poolChoice, setPoolChoice] = useState(() => getChoice()) // the pool to stake with (a checked address or the default)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null) // ErrorKey shown as a Notice
  const [slowWallet, setSlowWallet] = useState(false)
  const [flash, setFlash] = useState(null)
  const [earned, setEarned] = useState(0)
  const [earnedSince, setEarnedSince] = useState(null) // when Dibs started measuring rewards (not the first deposit)
  const [partly, setPartly] = useState(false) // some goal NIM is not staked (a gap, lib/stakeGap.js): the status links to Savings
  const [stakerAddress, setStakerAddress] = useState(null) // BUG-15: the account line shows the staker, not the funded address
  // BUG-01: a deposit waiting for the chain (survives reloads), and the outcomes it can end in.
  const [pend, setPend] = useState(() => { const p = pending.get(address); return isRestake(p) ? null : p }) // a restake record is settled by components/Restake.jsx, never by this deposit watcher
  const [recovered, setRecovered] = useState(null) // { nim }: Nimiq Pay errored but the stake grew
  const [unseen, setUnseen] = useState(false)
  const [rpcDown, setRpcDown] = useState(false)
  // Manage: null | 'manage' | 'move' | 'delete'. moveFrom (from "A new goal") opens Move from that goal into this one.
  const [sheet, setSheet] = useState(null)
  const [moveSrc, setMoveSrc] = useState(() => {
    if (!moveFrom || movesOpened.has(goalId)) return null
    movesOpened.add(goalId)
    return getGoal(address, moveFrom)
  })
  const closeSheet = useCallback(() => setSheet(null), [])
  const closeMoveSrc = useCallback(() => setMoveSrc(null), [])
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  // v2.2.2 together: the "Say thanks" sheet ({ friendId, brandName, hash }), the one-time together sheet, and a tick that
  // re-renders the thanks pills after a send so they flip to "Thanks sent" (the state lives in lib/together.js storage).
  const [thanks, setThanks] = useState(null)
  const [together, setTogether] = useState(false)
  const [, bumpThx] = useState(0)
  const openThanks = useCallback((a) => setThanks(a), [])
  const onThxDone = useCallback(() => bumpThx((n) => n + 1), [])

  const saved = goal ? savedNim(goal) : 0
  const remaining = goal ? Math.max(0, goal.targetNim - saved) : 0
  const savedShown = useCountUp(saved)
  const remainingShown = useCountUp(remaining)
  const suggested = goal ? Math.min(remaining, Math.ceil(goal.targetNim / weeksUntil(goal.deadline))) : 0
  // First deposit (2.1.16): a brand-new goal with nothing saved opens the Add field at a small start, never above the
  // wallet (lib/firstStart.js). A preset still wins; null (low wallet) falls back to today's value.
  const firstTime = Boolean(created && goal && goal.deposits.length === 0)
  const firstAmt = firstTime ? firstStartNim(balance, hasStaker, suggested) : null
  const [amount, setAmount] = useState(() => String(preset || firstAmt || Math.max(suggested, hasStaker ? 1 : MIN_NEW_STAKER_NIM)))
  const mode = modeParam || (created ? 'add' : 'details')
  // Details -> Add reuses this screen: start the field from the preset or the weekly suggestion again.
  const lastMode = useRef(mode)
  useEffect(() => {
    if (lastMode.current === mode) return
    lastMode.current = mode
    if (mode === 'add') setAmount(String(preset || Math.max(suggested, hasStaker ? 1 : MIN_NEW_STAKER_NIM)))
  }, [mode, preset]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // The chain decides whether the next deposit opens a staker (E2 needs 100 NIM) or adds to it.
    setStakerKnown(false) // re-gate the Pool row and the pool list until this read answers for the current address
    readStaker(address).then((st) => {
      setStakerKnown(true) // the read answered (staker or none); a failed read leaves this false (catch below)
      if (!st) { setHasStaker(false); return }
      setHasStaker(true); stakerFlag.set(address)
      if (st.delegation) rememberPool(st.delegation) // name the user's own pool everywhere (v1.5)
      setStakerAddress(st.address || null)
      const sum = stakeSummary(st, address, { switching: gate.paused }) // during a switch: no gap, no "Partly in your wallet"
      setEarned(sum.earned == null ? 0 : sum.byGoal[goalId] ?? 0) // this goal's share of Savings' figure; hidden when unknown
      setEarnedSince(sum.since)
      setPartly(sum.gap != null) // a gap: the status line says "Partly in your wallet" and opens Savings
    }).catch(() => { /* chain unreadable: keep the last known flag */ })
  }, [address, goalId, gate.paused])

  // The live pool list, loaded once per session and ONLY on the Add screen of a first deposit, and only once the chain
  // read has confirmed there is no staker (stakerKnown). This keeps an existing staker with no local flag from ever
  // requesting it. A failure leaves it null: the Pool row then shows the default with no "Change".
  useEffect(() => {
    if (!stakerKnown || hasStaker || mode !== 'add') return undefined
    let alive = true
    loadPools().then((p) => { if (alive) setPools(p) }).catch(() => { /* service down: default row, no Change */ })
    return () => { alive = false }
  }, [stakerKnown, hasStaker, mode])

  // Watches the pending deposit until the chain shows it or its deadline passes.
  // Runs on any goal screen, so reopening Dibs mid-deposit resumes here.
  useEffect(() => {
    if (!pend) return
    let stop = false
    waitForDeposit(pend, { address, untilMs: pend.deadline ?? pend.at + 10 * 60_000, isCancelled: () => stop || !alive.current }).then((r) => {
      if (stop || !alive.current) return
      const p = pending.get(address)
      if (!p || p.id !== pend.id) return
      if (r === 'landed') {
        const g = confirmPending(p, address)
        if (g) track('deposit', { goalId: p.goalId, depositId: p.id, nim: p.nim, tx: txHash(p.tx) || undefined })

        setPend(null)
        setHasStaker(true); stakerFlag.set(address)
        if (g && g.id === goalId) setGoal(g)
        // Dib moments (4c): queue what this deposit raised for the next Home show. A real deposit lands here even when the
        // user is on another goal's screen, so the Dib reacts on the next Home open. Read from the ledger the deposit
        // just wrote; no new chain read, no money call.
        if (g && !p.walletError) {
          const before = Math.min(1, (savedNim(g) - p.nim) / g.targetNim)
          const real = (d) => d.nim > 0 && d.kind !== 'move' && d.kind !== 'withdraw'
          const now = Date.now()
          const wk = weekStart(now)
          const firstDeposit = (g.deposits || []).filter(real).length === 1
          const newWeek = listGoals(address).flatMap((x) => (x.deposits || []).filter(real))
            .filter((d) => d.at && weekStart(new Date(d.at).getTime()) === wk).length === 1
          for (const m of depositMoments({ before, after: progress(g), firstDeposit, newWeek })) {
            enqueueMoment(m, { goalId: g.id, amount: m === 'deposit_done' ? p.nim : null })
          }
        }
        if (p.walletError) setRecovered({ nim: p.nim })
        else if (p.goalId === goalId) {
          setFlash({ nim: p.nim, tx: String(p.tx || '').slice(0, 6) })
          if (g) playDeposit(Math.min(1, (savedNim(g) - p.nim) / g.targetNim), progress(g)) // one sound: 100 % > 25/50/75 % > clink
          setTimeout(() => alive.current && setFlash(null), 6000)
        }
        refreshBalance()
        return
      }
      // Nothing landed in time.
      if (!p.walletError && !expired(p)) { setPend({ ...p }); return } // poll again
      pending.clear()
      setPend(null)
      if (p.goalId !== goalId) return
      if (p.walletError === 'DEP_CANCELLED') toast(t('err_DEP_CANCELLED_toast'))
      else if (p.walletError) setProblem(p.walletError)
      else setUnseen(true)
    })
    return () => { stop = true }
  }, [pend, address, goalId])

  // Daily quest: See how {brand} is doing, completed when this goal's details are shown (not the Add page).
  useEffect(() => {
    if (!goal) return
    const m = modeParam || (created ? 'add' : 'details')
    const detailsShown = !(m === 'add' && goal.status === 'saving' && savedNim(goal) < goal.targetNim)
    if (detailsShown) markDailyOpen({ k: 'goal', goalId }, listGoals(address))
  }, [goalId, address, modeParam, created, goal?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (balance != null) { setSlowWallet(false); return }
    const id = setTimeout(() => setSlowWallet(true), 30000)
    return () => clearTimeout(id)
  }, [balance])

  const milestone = useGoalMilestone(goal)
  // Get my card: the card flips (display only), then the pay screen opens exactly as before.
  const flip = useCardFlip(() => go('redeem', { goalId }))
  useBlockBack(busy) // Android back waits while Nimiq Pay has the deposit open

  // Unlock resumes from the chain (E11): steps done in the Lab, an app closed half way, refused txs. The saved
  // status follows the chain, and Get my card stays disabled while the NIM is not released yet.
  const [unlockSt, setUnlockSt] = useState(null)
  const [resumeHidden, setResumeHidden] = useState(() => resumeDismissed.has(goalId)) // × on the welcome-back banner
  // Another goal's unlock is running: this one cannot start its own (the chain state would be the other goal's).
  const otherUnlock = goal && goal.status === 'saving' ? unlockRunning(address, goal.id) : null
  const unlockable = Boolean(goal) && !otherUnlock && (goal.status === 'unlocking' || goal.status === 'ready' || (goal.status === 'saving' && saved >= goal.targetNim))
  useEffect(() => {
    if (!unlockable) { setUnlockSt(null); return undefined }
    let live = true
    const read = () => getUnlockState(getGoal(address, goalId), address).then((us) => {
      if (!live || !alive.current) return
      setUnlockSt(us)
      // During a switch the chain state is not this goal's unlock: never settle it (a reached goal would be flipped).
      // While the gate is still reading (loading), settle is paused too, so a recovery (no saved pointer, initial
      // paused false) cannot flip the goal before the chain read lands. It re-runs once the gate answers.
      const { goal: g } = settleGoal(address, getGoal(address, goalId), us, { paused: gate.paused || gate.loading })
      if (g) setGoal(g)
    }).catch(() => { /* chain unreadable: the Unlock screen says so; no state guessed here */ })
    read()
    const id = setInterval(read, 60_000)
    return () => { live = false; clearInterval(id) }
  }, [address, goalId, unlockable, goal?.status, gate.paused, gate.loading]) // eslint-disable-line react-hooks/exhaustive-deps

  // An empty goal next to another open goal for the same card (a duplicate after a recovery): offer to delete it.
  const twin = goal && goal.status === 'saving' && saved === 0 ? openGoalFor(listGoals(address).filter((g) => g.id !== goal.id), goal.itemId) : null
  const twinText = useDuplicateText('merge', twin)
  const rs = useReady(goal) // ready goals: does the saved NIM still cover the card at today's price (display only)

  if (!goal) return null
  // Welcome back (E11): a half-finished card unlock reads its step from the chain (resumeBanner / lib/unlock.js DONE)
  // and tells the user what is left. No buttons: the bottom button already continues. The × hides it for this launch.
  const resume = resumeBanner({
    goal,
    chain: unlockSt,
    releaseTime: unlockSt?.releaseAt != null ? readyTimeText(unlockSt.releaseAt, lang) : null,
    stepThisSession: unlockSteppedThisSession(),
    dismissed: resumeHidden,
  })
  const dismissResume = () => { resumeDismissed.add(goal.id); setResumeHidden(true) }
  const reached = saved >= goal.targetNim
  const pct = progress(goal)
  // v2.2.2 together moment (owner only): when a saving goal a friend chipped in to reaches 100 %, show the together sheet
  // once per goal. Queued after the ring burst (a short delay) so it never collides with it or the milestone moment; no
  // sheet when no contributor remains (all removed). markTogetherShown on open makes it once per goal forever.
  useEffect(() => {
    if (!reached || goal.status !== 'saving') return undefined
    if (!(friendsEnabled() && friendsIsOn()) || togetherShown(goal.id)) return undefined
    if (liveContributors(goal).length === 0) return undefined
    const id = setTimeout(() => { if (!alive.current) return; markTogetherShown(goal.id); setTogether(true) }, 1400)
    return () => clearTimeout(id)
  }, [goal.id, reached, goal.status]) // eslint-disable-line react-hooks/exhaustive-deps
  const switchPaused = gate.paused
  const amountNim = parseNim(amount)
  const p = planOf(goal)
  const brand = goalBrand(goal)
  const giftTag = giftOf(goal.id) // a gift goal shows a "For {name}" pill on its date line (display only)
  const brandName = (goal.brandName || brand.name || '').replace(/ gift card$/i, '')
  const pool = poolName()
  const tooMuch = balance != null && amountNim > balance
  // Which field message to show (lib/depositField.js, pure and tested). emptyWallet: a staker is open but the wallet
  // is under 1 NIM, so "add 0 NIM now" makes no sense; the no-staker low-balance case stays cantOpen (needs 100 NIM).
  const { cantOpen, underMin, emptyWallet, overBalance } = depositFieldFlags({ hasStaker, balance, amountNim, min: MIN_NEW_STAKER_NIM })
  const invalid = !amountNim || tooMuch || underMin || cantOpen
  // Quick picks scale with the goal: the weekly suggestion, a quarter of the target, everything left.
  // Manage (⋯): saving goals, ready goals (Change card, Get my NIM back), and any goal with 0 NIM and no unlock in
  // progress (Delete). Unlocking for the card: Change card only; never while unlocking to get the NIM back.
  // Only this goal's own pending deposit or pay lock closes it.
  const canManage = canManageGoal(goal, { pending: Boolean(pend && pend.goalId === goal.id), payLocked: payLockedFor(goal.id) })
  const empty = goal.status === 'saving' && saved === 0 && (goal.deposits.length > 0 || Boolean(twin)) && canManage
  // Add only while there is something to add; a goal at 100 % or past saving shows Details, except a top-up opened
  // from "Add {gap} NIM first" (the card costs more today than the goal saved).
  const adding = mode === 'add' && goal.status === 'saving' && (!reached || topUp)
  const withdraw = () => { setSheet(null); go('unlock', { goalId: goal.id, mode: 'withdraw' }) }
  // A ready goal's NIM is already unlocked and back in the wallet: Get my NIM back only records it as returned
  // (the same readyReturnPatch path as CardIssue). No transaction.
  const returnReady = () => {
    setSheet(null)
    const g = getGoal(address, goal.id)
    if (!g || g.status !== 'ready' || payLockedFor(g.id)) return
    const nim = savedNim(g)
    updateGoal(address, g.id, readyReturnPatch(g, nim))
    toast(t('withdraw_done', { nim: fmtNim(nim, lang) }))
    reset('home')
  }
  const withdrawing = goal.status === 'unlocking' && goal.unlockMode === 'withdraw'
  const returned = goal.status === 'withdrawn' ? goal.deposits.filter((d) => d.kind === 'withdraw').reduce((s, d) => s - d.nim, 0) : 0
  const rowLabel = (d) => d.kind === 'move' ? t(d.to ? 'row_moved_to' : 'row_moved_from', { name: localName(t, d.name || '', { title: true }) }) : d.kind === 'withdraw' ? t('row_returned') : d.kind === 'kept' ? t('row_kept') : null
  const quickStd = [...new Set([suggested, Math.ceil(goal.targetNim / 4), remaining])]
    .filter((q) => q > 0 && q <= remaining)
    .map((q, i) => ({ value: q, label: q === remaining ? t('goal_rest') : i === 0 ? t('pill_week') : t('pill_quarter') }))
  // First deposit: the three quick picks become amount-on-top chips [small start] [this week] [your wallet]. The week
  // chip is faded (still tappable) when it is above the wallet; the wallet chip shows only when it differs and is lower.
  const wal = balance != null ? Math.floor(balance) : null
  const quick = firstTime && firstAmt
    ? [{ value: firstAmt, label: fmtNim(firstAmt, lang), sub: t('fd_chip_small') },
       { value: suggested, label: fmtNim(suggested, lang), sub: t('pill_week'), dim: wal != null && suggested > wal },
       ...(wal != null && wal !== firstAmt && wal < suggested ? [{ value: Math.min(wal, remaining), label: fmtNim(Math.min(wal, remaining), lang), sub: t('fd_chip_wallet') }] : [])]
    : quickStd

  // One tap = one transaction. The chain decides new staker vs add stake, and whether it worked.
  const add = async () => {
    audioContext() // inside the tap, before any await: unlocks the "NIM added" sound for when the deposit lands
    setProblem(null); setRecovered(null); setUnseen(false); setRpcDown(false)
    const nim = amountNim
    if (invalid || busy || pending.get(address) || switchPaused) return
    playTick() // tap feel (4c): the onboarding tick on the Add press, silent when Sound is off
    setBusy(true)
    let st
    try {
      st = await readStaker(address)
    } catch {
      setRpcDown(true); setBusy(false)
      return
    }
    const exists = Boolean(st)
    setHasStaker(exists)
    if (exists) stakerFlag.set(address)
    if (!exists && nim < MIN_NEW_STAKER_NIM) { setBusy(false); return } // E2 shows under the field
    const p = startPending({ address, goalId: goal.id, nim, beforeLuna: stakedLuna(st), newStaker: !exists, from, chipHash })
    setPend(p)
    try {
      // First deposit only: stake with the chosen pool, re-validated here against the five checked addresses (the stored
      // choice is untrusted). When it is the default, pass nothing, so the call is exactly today's and uses the default.
      const validator = getChoice()
      const tx = await stakeNim({ nim, hasStaker: exists, ...(exists || sameAddress(validator, DEFAULT_POOL) ? {} : { validator }) })
      // Nimiq Pay sent it: wait for the chain, up to 10 minutes.
      pending.patch(address, { tx: String(tx?.hash || tx || ''), deadline: p.at + 10 * 60_000 })
    } catch (e) {
      const key = classify(e, 'deposit')
      // Even after an error, check the chain before saying anything: a cancel gets a short look,
      // any other error (Angelo's case) a longer one, during which the button stays locked.
      pending.patch(address, { walletError: key, deadline: Date.now() + (key === 'DEP_CANCELLED' ? 4000 : 45_000) })
    }
    setBusy(false)
    setPend(pending.get(address))
  }


  // Notices about a deposit in flight or just landed: shown on both Details and Add.
  const depositNotices = (
    <>
      {flash && (
        <div className="flash" role="status"><i>✓</i><div>{t('deposit_done', { amount: fmtNim(flash.nim, lang) })}{flash.tx && <small>{t('goal_added_sub', { tx: flash.tx + '…', pool })}</small>}</div></div>
      )}
      {recovered && (
        <Notice tone="info" title={t('deposit_recovered_title')} sub={t('deposit_recovered_body', { amount: fmtNim(recovered.nim, lang) })} safe={t('safe_nimSafe')} />
      )}
      {pend && pend.goalId === goal.id && pend.walletError !== 'DEP_CANCELLED' && (
        <Notice tone="wait" title={t('deposit_pending_title', { amount: fmtNim(pend.nim, lang) })} sub={t('deposit_pending_body')} />
      )}
      {unseen && <Notice tone="info" title={t('deposit_unseen_title')} sub={t('deposit_unseen_body')} />}
    </>
  )
  const problemNotices = (
    <>
      {slowWallet && (
        <Notice tone="wait" title={t('err_ENV_NO_CONSENSUS_title')} sub={t('err_ENV_NO_CONSENSUS_sub')}
          actions={[{ label: t('err_ENV_NO_CONSENSUS_action'), onClick: () => refreshBalance() }]} />
      )}
      {rpcDown && (
        <Notice tone="info" title={t('err_NET_RPC_DOWN_title')} sub={t('err_NET_RPC_DOWN_sub')}
          actions={[{ label: t('err_NET_RPC_DOWN_action'), onClick: () => add() }]} />
      )}
      {problem && (
        <Notice tone="info" title={t('err_GENERIC_title')} sub={t('err_GENERIC_sub')} safe={t('safe_nothingSent')}
          actions={[
            { label: t('err_GENERIC_action'), onClick: () => { setProblem(null); add() } },
            { label: t('err_GENERIC_action2'), onClick: () => { navigator.clipboard?.writeText(lastLogText()); toast(t('err_copied')) } },
          ]} />
      )}
    </>
  )
  const sheets = (
    <>
      {sheet === 'manage' && (
        <ManageSheet goal={goal} onClose={closeSheet}
          onChange={() => { setSheet(null); go('catalog', { changeFor: goal.id }) }}
          onMove={() => setSheet('move')}
          onGift={() => setSheet('gift')}
          onKeep={() => { clearGift(goal.id); toast(t('og_kept')); setSheet(null) }}
          onWithdraw={goal.status === 'ready' ? returnReady : withdraw}
          onDelete={() => setSheet('delete')} />
      )}
      {sheet === 'gift' && <GiftPickerSheet goal={goal} onClose={closeSheet} onTagged={() => setSheet(null)} />}
      {sheet === 'move' && <MoveSheet goal={goal} onClose={closeSheet} onMoved={(r) => { setGoal(r.from); setSheet(null) }} />}
      {sheet === 'delete' && <DeleteSheet goal={goal} onClose={closeSheet} />}
      {moveSrc && <MoveSheet goal={moveSrc} preselect={goal.id} onClose={closeMoveSrc} onMoved={(r) => { setGoal(r.to); setMoveSrc(null) }} />}
    </>
  )
  const onBack = canGoBack ? back : () => reset('home')
  const createdBand = created && goal.deposits.length === 0 && (
    <>
      <Stamp />
      <div className="dibs-band"><b>Dibs!</b><span>{t(firstTime ? 'fd_band' : 'goal_created')}</span></div>
    </>
  )

  // Add (Dibs 2.0 part 25): the chunky summary card, the amount card and the fixed Add bar. Display only: every amount,
  // handler, balance check and the deposit call are exactly as before; only the elements and their styling changed.
  if (adding) {
    // Display only: where this deposit takes the goal (bar and the percent before/after). The amount shown with
    // thousands separators; the value sent to Nimiq Pay stays the raw digits in `amount` (amountNim above).
    const amtDisplay = formatAmount(amount, lang)
    const prev = addPreview(saved, goal.targetNim, amountNim, balance)
    // First deposit: a small added amount that rounds to 0 % shows "<1%" instead of "0%" (display only).
    const fmtPctFd = (v) => (firstTime && v > 0 && v < 0.005 ? '<1%' : fmtPct(v, lang))
    return (
      <>
        <Header onBack={onBack} />
        <main className="screen addn gd-has-bar">
          {createdBand}
          {depositNotices}
          <ChunkyCard className="addn-sum">
            <span className="addn-sum-logo"><BrandLogo brand={brand} /></span>
            <div className="addn-sum-tx">
              <div className="addn-sum-title">{itemLabel(t, goal)}</div>
              <div className="addn-sum-sub">{Math.round(saved) > goal.targetNim
                ? t('add_hero_over', { extra: fmtNim(Math.round(saved - goal.targetNim), lang) })
                : t('add_hero_line', { pct: Math.round(pct * 100), saved: fmtNim(Math.round(savedShown), lang), target: fmtNim(goal.targetNim, lang) })}</div>
            </div>
          </ChunkyCard>
          {p.pace.kind === 'ahead' && !flash && !pend && <PaceLine pace={p.pace} dot={<GoalDot goal={goal} inline />} />}

          <ChunkyCard className="addn-amt">
            <label htmlFor="amt" className="addn-amt-lab">{t('goal_add_label')}</label>
            <div className={`addn-amt-field${cantOpen || underMin || emptyWallet || tooMuch ? ' bad' : ''}`}>
              <input id="amt" className="addn-amt-in" inputMode="numeric" value={amtDisplay} size={Math.max(1, amtDisplay.length)} onChange={(e) => {
                // Keep the digits in state and format only for display: the caret is put back after the same digit
                // once a separator shifts. The value sent to the deposit (amountNim) is these digits, as before.
                const el = e.target
                const left = digitsBefore(el.value, el.selectionStart)
                const next = cleanDigits(el.value)
                const shown = formatAmount(next, lang)
                el.value = shown
                const c = caretAfterDigits(shown, left)
                try { el.setSelectionRange(c, c) } catch { /* selection not settable here: the field still updates */ }
                setAmount(next)
              }} />
              <span className="addn-amt-unit">NIM</span>
            </div>
            <AmountFiat nim={amountNim} />
            {cantOpen ? (
              <p className="addn-bad" role="alert"><i className="addn-bad-ic" aria-hidden="true">!</i><span>{t('err_DEP_NOT_ENOUGH_field', { amount: fmtNim(balance, lang) })}<small>{t('err_DEP_NOT_ENOUGH_hint')}</small></span></p>
            ) : (
              <>
                <div className="addn-bar" aria-hidden="true">
                  <i className="addn-bar-saved" style={{ width: `${prev.savedW}%` }} />
                  <i className="addn-bar-new" style={{ width: `${prev.addW}%` }} />
                </div>
                <div className="addn-prev">
                  <div className="addn-prev-l">
                    <div className="addn-pct"><span>{fmtPctFd(prev.p0 / 100)}</span><span className="arr">{' → '}</span><span>{fmtPctFd(prev.p1 / 100)}</span></div>
                    <div className="addn-prev-sub">{t(tooMuch ? 'add_with_have' : 'add_after')}</div>
                  </div>
                  <div className="addn-prev-r">
                    <div className="addn-bal">{balance == null ? '…' : fmtNim(balance, lang)} NIM</div>
                    <div className="addn-prev-sub">{t('stake_row_wallet')}</div>
                  </div>
                </div>
                {underMin && <p className="addn-bad" role="alert"><i className="addn-bad-ic" aria-hidden="true">!</i><span>{t('err_DEP_FIRST_UNDER_MIN_field', { min: MIN_NEW_STAKER_NIM })}</span></p>}
                {emptyWallet && <p className="addn-bad" role="alert"><i className="addn-bad-ic" aria-hidden="true">!</i><span>{t('err_DEP_EMPTY_field')}</span></p>}
                {overBalance && <p className="addn-bad" role="alert"><i className="addn-bad-ic" aria-hidden="true">!</i><span>{t('err_DEP_ABOVE_BALANCE_field', { nim: fmtNim(balance, lang) })}</span></p>}
                <div className={`pills${firstTime && firstAmt ? ' fd-chips' : ''}`}>
                  {underMin && <button type="button" className="pill fix" onClick={() => setAmount(String(MIN_NEW_STAKER_NIM))}>{MIN_NEW_STAKER_NIM} NIM</button>}
                  {overBalance && balance >= (hasStaker ? 1 : MIN_NEW_STAKER_NIM) && <button type="button" className="pill fix" onClick={() => setAmount(String(Math.floor(balance)))}>{fmtNim(balance, lang)}</button>}
                  {quick.map((q) => (
                    <button type="button" key={q.value} className={`pill${amountNim === q.value ? ' on' : ''}${q.dim ? ' fd-dim' : ''}`} onClick={() => setAmount(String(q.value))}>{q.label}{q.sub && <small>{q.sub}</small>}</button>
                  ))}
                </div>
                {balance == null && <p className="small">{t('goal_reading')}</p>}
                {!hasStaker && !underMin && !tooMuch && <p className="small">{t('goal_first_note', { min: MIN_NEW_STAKER_NIM })}</p>}
              </>
            )}
          </ChunkyCard>
          {/* First deposit: the reassurance note sits right under the amount card (below the 100 NIM staker hint) and
              above the pool choice, so it is seen without scrolling. Outside firstTime, add_stake_note stays below the
              pool row exactly as before. */}
          {firstTime && <p className="addn-note fd-safe"><span className="addn-note-ic" aria-hidden="true"><Icon name="shield" size={16} /></span>{t('fd_safe', { pool })}</p>}
          {stakerKnown && !hasStaker && !cantOpen && (
            <PoolRow pools={pools} value={poolChoice} disabled={busy || !!pend}
              onChange={(a) => { if (setChoice(a)) setPoolChoice(getChoice()) }} />
          )}
          {!firstTime && <p className="addn-note"><span className="addn-note-ic" aria-hidden="true"><Icon name="info" size={16} /></span>{t('add_stake_note', { pool })}</p>}
          {switchPaused && <SwitchPausedNotice gate={gate} which="add" />}
          {problemNotices}
        </main>
        <div className="gd-bar">
          <ChunkyButton variant="primary" size={64} className="gd-bar-btn cap addn-btn" disabled={busy || !!pend || invalid || balance == null || switchPaused} onClick={add}>
            <span>{pend ? t('deposit_button_waiting') : cantOpen ? t('goal_add_min', { min: MIN_NEW_STAKER_NIM }) : t('goal_add', { nim: fmtNim(amountNim, lang) })}</span>
            {!pend && <small>{balance == null ? t('goal_waiting_balance') : cantOpen ? t('goal_add_min_sub', { amount: fmtNim(balance, lang) }) : p.pace.kind === 'ahead' && !flash ? t('add_extra') : t('confirm_hint')}</small>}
          </ChunkyButton>
          {firstTime && <button type="button" className="fd-later" onClick={() => reset('home')}>{t('fd_later')}</button>}
        </div>
        {sheets}
      </>
    )
  }

  // Details: the hero, the pace band, About this card, then the history. No amount field here.
  // Dibs 2.0 part 8b: the bottom action is a fixed bar holding one chunky primary button. Same label logic, disabled
  // states and handlers as before; no bar (and no reserved space) in the states that had no button today.
  const unlockBtn = (goal.status === 'unlocking' && !withdrawing) || (goal.status === 'saving' && reached)
  // Instant Home (13b): while start() refreshes behind the snapshot, every money action is disabled (refreshing).
  const bottomBtn = goal.status === 'saving' && !reached
    ? <ChunkyButton variant="primary" size={56} className="gd-bar-btn" disabled={switchPaused || refreshing} onClick={() => go('goal', { goalId: goal.id, mode: 'add' })}>{t('goal_add_nim')}</ChunkyButton>
    : withdrawing
    ? <ChunkyButton variant="primary" size={56} className="gd-bar-btn" disabled={refreshing} onClick={() => go('unlock', { goalId: goal.id, mode: 'withdraw' })}>{t('manage_back')}</ChunkyButton>
    : unlockBtn
    ? (otherUnlock
        ? <ChunkyButton variant="primary" size={56} className="gd-bar-btn" disabled>{t('goal_unlock')}</ChunkyButton>
        : unlockSt?.state === 'waiting' && unlockSt.releaseAt != null
        ? <ChunkyButton variant="primary" size={56} className="gd-bar-btn" disabled>{t('card_get')}</ChunkyButton>
        : <ChunkyButton variant="primary" size={56} className="gd-bar-btn" disabled={switchPaused || refreshing} onClick={() => go('unlock', { goalId: goal.id })}>{t('goal_unlock')}</ChunkyButton>)
    : goal.status === 'ready' && !goalCardIssue(goal)
    ? <ChunkyButton variant="primary" size={56} className="gd-bar-btn cap" disabled={refreshing} onClick={flip.start}><span>{t('goal_buy', { name: itemName(t, goal) })}</span>{rs?.kind === 'short' && <small>{t('ready_buy_sub')}</small>}</ChunkyButton>
    : null
  return (
    <>
      <Header onBack={onBack} />
      <main className={`screen${bottomBtn ? ' gd-has-bar' : ''}`}>
        {createdBand}
        {depositNotices}
        {resume && (
          <div className="resume-wrap">
            <Notice tone="info" title={t('err_UNL_RESUME_title', { done: resume.done, total: resume.total })} sub={t(resume.subKey, resume.vars)} />
            <button type="button" className="resume-x" aria-label={t('ob_close')} onClick={dismissResume}>×</button>
          </div>
        )}
        <CardFlip flip={flip} back={<GiftFace brand={brand} label={t('flip_gift')} title={t('flip_face', { brand: brandName, amount: detailText(t, goal, { short: true }) })} />}>
        {/* Dibs 2.0 part 8a: the top card is a chunky card (card colours, not navy). Same content as before, restyled. */}
        <ChunkyCard as="section" className="hero goal-detail gd2">
          <div className="top">
            <span className="gd-logo"><BrandLogo brand={brand} /></span>
            <div className="grow"><div className="t1">{keepTail(itemLabel(t, goal))}</div><div className="t2">{giftTag ? <span className="gift-pill">{t('frd_gift_for', { name: giftTag.name })}</span> : <OccasionPill goalId={goal.id} />}{fmtDate(goal.deadline, lang)} · {t(p.daysLeft === 1 ? 'days_left_one' : 'days_left_other', { count: p.daysLeft })}</div></div>
            {canManage && <button type="button" className="gd-more" aria-label={t('manage_btn')} aria-haspopup="dialog" onClick={() => setSheet('manage')}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
            </button>}
          </div>
          <div className="mid">
            <GoalRing goal={goal} pct={pct} milestone={milestone} ready={rs} size={128} stroke={14} />
            <div>
              <div className="n"><Num value={fmtNim(Math.round(savedShown), lang)} /> NIM</div>
              {rs
                ? <div className="m">{t('ready_saved_line')}<br />{t('ready_card_about', { price: fmtNim(rs.price, lang) })}</div>
                : <div className="m">{t('goal_of2', { target: fmtNim(goal.targetNim, lang) })} · {t('goal_to_go', { amount: fmtNim(Math.round(remainingShown), lang) })}</div>}
              <GoalStatus goal={goal} earned={earned} ready={rs} partly={partly && !gate.paused} switching={gate.paused} />
            </div>
          </div>
          {rs && rs.kind !== 'covered' && <ReadyBox rs={rs} compact={goal.status !== 'ready'} /> /* unlocking: the short lines (the NIM is not back yet). Covered: no box (v1.1.12) */}
          {/* The milestone path replaces the milestone banner on this screen (app thresholds, same as the Home v2 cards). */}
          <MilestonePath percent={pct * 100} />
          {goal.status === 'unlocking' && unlockSt?.state === 'waiting' && unlockSt.releaseAt != null && <DidYouKnow list="U" />}
          {/* "Saving from" + address and "Pool" + pool as two soft boxes. Same data and taps as the v1.11 account row. */}
          {saved > 0 && stakerAddress && (
            <div className="gd-acct">
              <button type="button" className="gd-box gd-box-addr" aria-label={t('addr_copy')} onClick={async () => { if (await copyText(stakerAddress)) toast(t('addr_copied')) }}>
                <span className="gd-box-lab">{t('goal_account', { address: '' }).trim()}</span>
                <span className="gd-box-val gd-addr">{shortAddress(stakerAddress)}</span>
              </button>
              <div className="gd-box">
                <span className="gd-box-lab">{t('stake_pool')}</span>
                <span className="gd-box-val gd-pool">● {pool}</span>
              </div>
            </div>
          )}
        </ChunkyCard>
        </CardFlip>
        {/* Chip in (v2.2): a friend's chip-ins waiting to be added (newest first), then the switch card, both above the Dib
            row. Only on a saving goal under 100 % that is not unlocking, with Friends on. The switch card follows chipEligible. */}
        {friendsEnabled() && friendsIsOn() && chipEligible(goal, pctOf(goal)) && (<>
          {getInbox().filter((e) => e.goalId === goal.id && !e.added).slice().reverse().map((e) => (
            <ChipWaitCard key={e.hash} goal={goal} brand={brand} entry={e} onThanks={openThanks} />
          ))}
          <ChipSwitchCard goal={goal} brand={brand} />
        </>)}
        <DibRow goal={goal} plan={p} />
        {/* v2.2.2 together: the owner's thanks sheet and the one-time together moment (both display + a signed relay). */}
        {thanks && <ThanksSheet friendId={thanks.friendId} brandName={thanks.brandName} hash={thanks.hash} onClose={() => setThanks(null)} onSent={onThxDone} onHidden={onThxDone} />}
        {together && <TogetherSheet goal={goal} brand={brand} onClose={() => setTogether(false)}
          onStartUnlock={() => { setTogether(false); go('unlock', { goalId: goal.id }) }}
          onSayThanks={(c) => { setTogether(false); setThanks({ friendId: c.id, brandName: brand.name, hash: c.hash }) }} />}
        {/* v1.11 Weekly plan card: the week dots, the pace state and (at 2+ weeks to catch up) Move / Get my NIM back. */}
        {goal.status === 'saving' && (
          <WeeklyPlan goal={goal} canManage={canManage} startUnlockBy={startUnlockBy(goal)}
            onMove={() => setSheet('move')} onWithdraw={withdraw} onDelete={() => setSheet('delete')} />
        )}
        {goal.status === 'saving' && <CardTodayBlock goal={goal} onAdd={(gap) => go('goal', { goalId: goal.id, mode: 'add', amount: gap, topUp: true })} />}
        <GoalWeekCard goal={goal} />
        <AboutCard goal={goal} brand={brand} />
        <CardIssue goal={goal} />

        {reached && goal.status === 'saving' && <div className="ok">{t('goal_reached')}</div>}
        {empty && (
          twin
            ? <Notice tone="info" title={twinText} actions={[{ label: t('change_exists_open'), onClick: () => go('goal', { goalId: twin.id }) }, { label: t('manage_delete'), onClick: () => setSheet('delete') }]} />
            : <div className="empty-row"><span>{t('goal_empty')}</span><button type="button" className="link-danger" onClick={() => setSheet('delete')}>{t('manage_delete')}</button></div>
        )}
        {goal.status === 'withdrawn' && (
          <>
            <div className="ok">{t('withdraw_returned_body', { nim: fmtNim(returned, lang), date: fmtDate(goal.withdrawnAt || goal.createdAt, lang) })}</div>
            <div className="empty-row"><span>{t('withdraw_returned')}</span><button type="button" className="link-danger" onClick={() => setSheet('delete')}>{t('manage_delete')}</button></div>
          </>
        )}
        {otherUnlock && reached && (
          <Notice tone="info" title={t('unlock_busy_title', { name: itemName(t, otherUnlock, { title: true }) })} sub={t('unlock_busy_sub')} safe={t('safe_nimSafe')}
            actions={[{ label: t('unlock_busy_action'), onClick: () => go('goal', { goalId: otherUnlock.id }) }]} />
        )}
        {problemNotices}

        {goal.deposits.length > 0 && (
          <div className="gd-plan">
            <div className="gd-sec"><h3>{t('goal_deposits')}</h3><span className="gd-sec-r">{t('goal_count', { count: goal.deposits.filter((d) => !d.kind).length, total: fmtNim(saved, lang) })}</span></div>
            <ChunkyCard as="section" className="dep2">
              {goal.deposits.slice().reverse().map((d) => {
                // Deposits get a mint coins tile; moves, withdrawals and other kinds a track tile. Labels and taps as today.
                // A chip-in added by a friend (d.from, v2.2) shows the friend's avatar and "From {name} · chipped in".
                const tile = !d.kind ? { icon: 'coins', mint: true } : d.kind === 'move' ? { icon: 'swap' } : { icon: 'wallet' }
                const f = d.from ? (friendInfo(d.from) || {}) : null
                const fname = f ? (f.name || t('frd_title')) : null
                return (
                  <div className={`dep2-row${d.kind ? ' ' + d.kind : ''}`} key={(d.id || d.tx) + d.at}>
                    {f
                      ? <span className="dep2-ic cp-av-ic" aria-hidden="true"><FriendAvatar avatar={f.avatar} name={fname} size={30} /></span>
                      : <span className={`dep2-ic${tile.mint ? ' mint' : ''}`} aria-hidden="true"><Icon name={tile.icon} size={17} /></span>}
                    <span className="dep2-tx"><b className="dep2-amt">{d.nim < 0 ? '−' : '+'}{fmtNim(Math.abs(d.nim), lang)} NIM</b>{f ? <small className="dep2-note">{t('cp_row', { name: fname })}</small> : (rowLabel(d) && <small className="dep2-note">{rowLabel(d)}</small>)}
                      {f && d.chipHash && !isThxHidden(d.chipHash) && <ThanksPill sent={isThanked(d.chipHash)} onClick={() => openThanks({ friendId: d.from, brandName: brand.name, hash: d.chipHash })} />}</span>
                    <span className="dep2-date">{Date.now() - Date.parse(d.at) < 60_000 ? t('goal_just_now') : fmtDate(d.at, lang)}</span>
                  </div>
                )
              })}
              {earned > 0 && (
                <div className="dep2-row">
                  <span className="dep2-ic mint" aria-hidden="true"><Icon name="coins" size={17} /></span>
                  <span className="dep2-tx"><b className="dep2-amt dep2-earn">{t('goal_earned_row', { amount: fmtEarned(earned, lang) })}</b></span>
                  <span className="dep2-date">{t('goal_since', { date: fmtDate([goal.deposits[0].at, earnedSince].filter(Boolean).sort().at(-1), lang) })}</span>
                </div>
              )}
            </ChunkyCard>
          </div>
        )}

        {switchPaused && (goal.status === 'saving' || goal.status === 'unlocking') && <SwitchPausedNotice gate={gate} which={reached || goal.status === 'unlocking' ? 'unlock' : 'add'} />}
      </main>
      {bottomBtn && <div className="gd-bar">{bottomBtn}</div>}
      {sheets}
    </>
  )
}

// Add NIM: the amount being typed, in the user's currency, through the header pill's path (useFiat, fmtFiatValue).
// Display only: it reads the amount and never writes it. Nothing for 0, an empty or non-numeric field, or no live rate.
function AmountFiat({ nim }) {
  const { lang } = useApp()
  const fiat = useFiat()
  const value = nim > 0 ? fmtFiatValue(nim, fiat, lang) : null
  if (!value) return null
  return <p className="amount-fiat">≈ {value}</p>
}

// About this card (Details): what the card is, the goal's own version (no works-with line since v1.1.12), how the shop
// delivers it, and its price under the same rule as the catalogue tiles (the live price, or "Price confirmed at
// checkout" when the shop gave none). Never the brand's list of versions: a USA card says USA.
function AboutCard({ goal, brand }) {
  const { t, lang, toast } = useApp()
  useCatalogReady() // re-render when the catalogue lands (2.1.3) so the price chip fills in
  const item = findItem(goal.itemId)
  const version = goalVersion(goal)
  const region = t(`region_${version.region}`)
  const estimated = item?.live === false
  return (
    <div className="gd-plan">
      <div className="gd-sec"><h3>{t('about_title')}</h3></div>
      <ChunkyCard as="section" className="ab2">
        <div className="ab2-head">
          <span className="gd-logo"><BrandLogo brand={brand} /></span>
          <div className="ab2-htx">
            <div className="ab2-item">{itemLabel(t, goal)}</div>
            {brand.about && <p className="ab2-desc">{t(brand.about)}</p>}
          </div>
        </div>
        {/* Region, delivery and the price note as chips (same data, no new facts). */}
        <div className="ab2-chips">
          {region && <span className="ab2-chip"><Icon name="flag" size={14} />{region}</span>}
          {brand.delivers && <span className="ab2-chip"><Icon name="bag" size={14} />{t(`delivers_${brand.delivers}`)}</span>}
          {estimated
            ? <button type="button" className="ab2-chip ab2-chip-btn" onClick={() => toast(t('price_checkout_info'))}><Icon name="info" size={14} />{t('price_checkout')}</button>
            : item?.usd != null && <span className="ab2-chip"><Icon name="coins" size={14} />{t('plan_price', { usd: fmtUsd(item.usd, lang) })}</span>}
        </div>
      </ChunkyCard>
    </div>
  )
}
