import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { itemLabel } from '../lib/itemName.js'
import { BrandLogo, Header, Icon, Notice, useFiat } from '../components/ui.jsx'
import { ChunkyButton, ChunkyCard, DibSays } from '../components/chunky.jsx'
import { Dib } from '../components/Dib.jsx'
import { brandOf, brandRegion, catalogBrands, itemSoldOut } from '../lib/brands.js'
import { NotifyRow } from '../components/NotifyRow.jsx'
import { productKey } from '../lib/watch.js'
import { findItem } from '../lib/catalog.js'
import { useCatalogReady } from '../lib/useCatalog.js'
import { cardTakenBy, createGoal, getGoal, listGoals, openGoalFor, savedNim, updateGoal } from '../lib/goals.js'
import { cardChangePatch, payLockedFor } from '../lib/availability.js'
import { usdToNim } from '../lib/price.js'
import { targetUsdOf } from '../lib/readyState.js'
import { poolName } from '../lib/pace.js'
import { playPop } from '../lib/sound.js'
import { enqueueMoment } from '../lib/dibMoments.js'
import Num from '../components/Num.jsx'
import { addDays, fmtDate, fmtNim, fmtUsd } from '../lib/format.js'
import { startDayForDays, localDate, SHOW_DAYS } from '../lib/startBy.js'
import { fmtFiatValue } from '../lib/fiatValue.js'
import { useCountUp } from '../lib/useCountUp.js'
import { track } from '../lib/stats.js'
import { getUnlockState } from '../lib/unlockFlow.js'
import { duplicateMessage, duplicateText, needsChainRead } from '../lib/duplicate.js'
import { useDuplicateText } from '../components/useDuplicateText.js'
import { readyTimeText } from '../components/ReleaseClock.jsx'
import { fmtCompact, minsSince, pickPlanItem, planWeeks, walletPct } from './planView.js'
import { claim as claimWish, setGift } from '../lib/gifts.js'
import { OCCASIONS, birthdayDateOk, holidaysDate, occasionDays, setTag, tomorrowYmd } from '../lib/occasions.js'
import { isIOS } from '../lib/platform.js'
import OccasionArt from '../components/OccasionArt.jsx'

const InfoIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 7.5h.01" />
  </svg>
)

// BUG-17: targetUsdOf (lib/readyState.js) adds a 10 % safety margin to an item with no live shop quote. Ready goals
// use the same rule for today's price.

// "add about **4,273 NIM** a week" -> text with the ** parts in <b>. Text nodes only, never HTML.
const Bold = ({ text }) => text.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))

const OPTIONS = [
  { key: 'plan_w2', days: 14 },
  { key: 'plan_m2', days: 61 },
  { key: 'plan_m6', days: 183 },
]

// Dibs 2.0 part 16: the plan timeline as a path. A coral start node (flag), small hollow week dots on a track, a
// butter end node (gift). One dot per week up to 12; past 12 weeks the dots cap at 12, evenly spaced. "Today" and the
// deadline sit under the ends. Same week count as before (screens/planView.js planWeeks), display only.
function PlanTimeline({ days, left, right }) {
  const dots = Math.min(12, Math.max(0, planWeeks(days) - 1))
  return (
    <div className="pth">
      <div className="pth-track" aria-hidden="true">
        <span className="pth-node start"><Icon name="flag" size={18} stroke={2.4} /></span>
        <span className="pth-mid">{Array.from({ length: dots }).map((_, i) => <i key={i} className="pth-dot" />)}</span>
        <span className="pth-node end"><Icon name="gift" size={18} stroke={2.4} /></span>
      </div>
      <div className="pth-lab"><span>{left}</span><span>{right}</span></div>
    </div>
  )
}

// v1.11.1 part 2 "Occasions": the date row that replaces the three pills for a holidays or birthday goal. holidays shows
// the fixed date and an "Other dates" button back to the pills. birthday (v1.11.2): ONE native date picker, mounted the
// whole time Plan is open from Birthday, with a stable key and a fixed slot in the tree (always the last child of the
// same label), so committing a date never swaps it for another element and the open iOS picker never closes on its own.
// The input value is a draft that starts at tomorrow, so iOS opens on tomorrow, not today; the draft changes nothing in
// the row (the row reads the committed bday). On iOS the date is committed only on blur (the picker closing); on Android
// and the rest, onChange commits too (v1.11.3), because the calendar can close while the input keeps focus and no blur
// arrives, which would leave the row on "Pick the date". min tomorrow, max one year ahead, local dates. Reuses the
// per-week string.
const p2 = (n) => String(n).padStart(2, '0')
const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
function OccasionDateRow({ occ, date, weekly, bday, draft, onDraft, onCommit, onOther }) {
  const { t } = useApp()
  const now = new Date()
  const min = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)) // tomorrow, local
  const max = ymd(new Date(now.getFullYear() + 1, now.getMonth(), now.getDate())) // one year ahead, local
  if (occ === 'birthday') {
    const name = t('occ_bday')
    return (
      <label className="occ-datepick">
        <span className="occ-art-wrap" aria-hidden="true"><OccasionArt kind="birthday" size="small" /></span>
        <span className="occ-datepick-mid">
          {bday
            ? <span className="occ-daterow-tx">{date} · {name} · {weekly}</span>
            : <span className="occ-datepick-tx">{t('occ_date_pick')}</span>}
          {bday && <span className="occ-daterow-btn" aria-hidden="true">{t('occ_change')}</span>}
        </span>
        <input key="occ-bday-input" data-occ-bday type="date" min={min} max={max} value={draft}
          onChange={(e) => onDraft(e.target.value)} onBlur={(e) => onCommit(e.target.value)} />
      </label>
    )
  }
  const name = t('occ_hol')
  return (
    <div className="occ-daterow">
      <span className="occ-art-wrap" aria-hidden="true"><OccasionArt kind={occ} size="small" /></span>
      <span className="occ-daterow-tx">{date} · {name} · {weekly}</span>
      <button type="button" className="occ-daterow-btn" onClick={onOther}>{t('occ_other')}</button>
    </div>
  )
}

// Accepts { brandKey, region, itemId } (region and value picked on the brand sheet), { brandKey, region } (first value)
// or the old { itemId }. The value is not picked here any more: Back goes to the sheet's catalogue.
// changeFor: swap this goal's card instead of creating a goal (its card is no longer available). The goal keeps its
// deposits, saved NIM, deadline and history; only the card and the target (today's price) change. No transaction.
export default function Plan({ brandKey, region = null, itemId, moveFrom = null, changeFor = null, giftFor = null, occasion = null }) {
  const { t, lang, address, balance, prices, back, reset, toast, go } = useApp()
  const fiat = useFiat()
  const { loaded } = useCatalogReady() // 2.1.3: the catalogue loads after Home; wait for it before pricing a new goal
  const [claiming, setClaiming] = useState(false) // waiting on the gift claim before the goal is made
  const [giftErr, setGiftErr] = useState(null) // 'taken' | 'fail'
  const [giftNotice, setGiftNotice] = useState(null) // the gift notice element, scrolled into view when it appears
  useEffect(() => { if (giftErr && giftNotice) giftNotice.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [giftErr, giftNotice])
  const changing = changeFor ? getGoal(address, changeFor) : null
  const fromItem = itemId ? findItem(itemId) : null
  const key = brandKey || brandOf(fromItem)?.key
  const brand = catalogBrands().find((b) => b.key === key)
  const version = brand ? brandRegion(brand, region || fromItem?.region) : null
  const amounts = version ? version.items : fromItem ? [fromItem] : []
  // The sheet's value when it is one of this version's values (still sold); else the first value, as before.
  const { item, found } = pickPlanItem(amounts, itemId)
  const [days, setDays] = useState(61)
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(id) }, [])
  useEffect(() => { if (!found) console.warn('[plan] itemId not in this version, first value used', itemId) }, [found, itemId])

  // v1.11.1 part 2 "Occasions": a holidays or birthday preset replaces the three pills with a date row; gift adds a
  // line above them. Never for a Change or a Friends gift (those keep their own behaviour and label). The occasion
  // only presets the date and tags the goal; the card and the amount are chosen exactly as today.
  const occActive = OCCASIONS.includes(occasion) && !changing && !giftFor
  const [occ] = useState(occActive ? occasion : null)
  const [preset, setPreset] = useState(occActive && (occasion === 'holidays' || occasion === 'birthday'))
  const [bday, setBday] = useState('') // birthday: the committed 'YYYY-MM-DD', '' until a valid date is chosen
  const [bdayDraft, setBdayDraft] = useState(() => tomorrowYmd()) // the picker's own value, so iOS opens on tomorrow
  const [bdayBad, setBdayBad] = useState(false) // the last commit was an invalid date (today, past, too far, garbage)
  // Commit on blur (the picker closing). The draft keeps the input controlled; only a date that passes birthdayDateOk is
  // kept, so an auto-filled today or a value that ignores min/max never becomes the goal date (createGoal gets days >= 1).
  const commitBday = (val) => {
    setBdayDraft(val)
    if (birthdayDateOk(val)) { setBday(val); setBdayBad(false) } else setBdayBad(true)
  }
  // Read navigator once, guarded for tests / SSR where it is absent. iOS keeps the v1.11.2 behaviour: the draft changes
  // on each pick, the date is committed on blur only (one stable input, opening on tomorrow). Every other platform also
  // commits on change, so Android, whose calendar can close while the input keeps focus, shows the date right away
  // instead of waiting for a blur that may never come. Committing the same date again on the later blur changes nothing.
  const ios = typeof navigator !== 'undefined' && isIOS(navigator.userAgent, navigator.maxTouchPoints)
  const draftBday = (val) => { if (ios) setBdayDraft(val); else commitBday(val) }

  // One open goal per card: Change card never moves a goal onto a card another open goal already has.
  const taken = changing && item ? cardTakenBy(listGoals(address), item.id, changing.id) : null
  const takenText = useDuplicateText('change', taken)
  // Display only: null until prices load, so the first real target appears without counting from 0.
  const targetShown = useCountUp(item && prices ? usdToNim(targetUsdOf(item), prices.nimUsd) : null)
  // The catalogue loads after Home is fresh (2.1.3): until it is in, findItem has no item to price the card from, so a
  // card restored on Plan after a reload would read as gone. Show a short loading state and re-render when it lands,
  // instead of the blank "card gone" path. A card that is genuinely no longer sold still falls through to Change card.
  if (!loaded) {
    return <><Header onBack={back} /><main className="screen"><p className="sub">{t('loading_short')}</p></main></>
  }
  if (!item) return null
  if (!prices) {
    return <><Header onBack={back} /><main className="screen"><p className="sub">{t('loading')}</p></main></>
  }

  const estimated = item.live === false
  // A sold-out card is never savable as a new goal, and never a Change-card target (spec section 0). Create / Switch
  // stay disabled and a sold-out notice with Notify me shows. Reached only on a restored route or a preset landing on a
  // value that went out of stock; the brand sheet already blocks Call dibs for a sold-out region.
  const soldOut = itemSoldOut(item)
  const targetNim = usdToNim(targetUsdOf(item), prices.nimUsd)
  // The effective days: a holidays preset uses the days to the holidays date, a birthday preset the days to the picked
  // date (null until one is chosen), gift/none the pills. deadline, weeks and weekly come from it exactly as for the
  // pills, so createGoal is called with the same arguments as a pill goal with those days.
  const holDate = occ === 'holidays' ? holidaysDate(now) : null
  const usePreset = Boolean(occ) && preset && (occ === 'holidays' ? Boolean(holDate) : true)
  const needDate = usePreset && occ === 'birthday' && !bday // Create disabled, no timeline until a date is picked
  const effDays = usePreset
    ? (occ === 'holidays' ? occasionDays('holidays', { pillDays: days, now }) : (bday ? occasionDays('birthday', { picked: bday, now }) : null))
    : days
  const dDays = effDays == null ? days : effDays
  const deadline = addDays(dDays)
  const weeks = planWeeks(dDays)
  const weekly = Math.ceil(targetNim / weeks)
  const mins = minsSince(prices.at, now)
  const ago = mins == null ? null : mins < 1 ? t('ago_now') : t('ago_min', { n: mins })
  const pct = walletPct(balance, targetNim)
  const weeklyFiat = fmtFiatValue(weekly, fiat, lang)
  const b = brand || brandOf(item)
  const regionKey = item.region || version?.key || null

  const switchCard = () => {
    if (soldOut) return // a sold-out card is never a Change-card target
    const g = getGoal(address, changing.id)
    if (!g || payLockedFor(g.id) || cardTakenBy(listGoals(address), item.id, g.id)) return
    updateGoal(address, g.id, cardChangePatch(g, { item, targetNim, brand: b, nimUsd: prices.nimUsd }))
    toast(t('change_done'))
    reset('goal', { goalId: g.id })
  }

  // Make the goal exactly as today, then (for a gift) remember who it is for. This block is byte-for-byte the normal
  // create path; the gift claim is the one guarded step added before it.
  const makeGoal = () => {
    playPop() // the Dibs! stamp, from this tap
    const goal = createGoal(address, { item, targetNim, deadline, brand: b, nimUsd: prices.nimUsd })
    enqueueMoment('new_goal', { goalId: goal.id }) // Dib greets the new goal on the next Home show (4c)
    track('goal_created', { goalId: goal.id, brand: b?.key || undefined, itemId: item.id, usd: item.usd, weeks })
    if (giftFor) setGift(goal.id, { friendId: giftFor.id, name: giftFor.name, brandKey: key, state: 'claimed' })
    else if (occ) setTag(goal.id, occ) // v1.11.1 part 2: tag the goal with its occasion (never for a Friends gift)
    reset('goal', { goalId: goal.id, created: true, moveFrom })
  }

  const create = () => {
    if (soldOut) return // a sold-out card is never savable as a new goal (the button is already disabled)
    // v1.11.2: never create a birthday goal without a valid date (days >= 1). The button is already disabled while
    // needDate is true; this is the belt-and-braces guard right before any goal is made.
    if (usePreset && occ === 'birthday' && !(Number(effDays) >= 1)) return
    // One open goal per card (10 Nov: a goal created again after a reinstall sat next to the recovered one at 0 %).
    // Runs before any claim: if a goal for this card is already open, today's behaviour runs and no claim is made.
    const existing = openGoalFor(listGoals(address), item.id)
    if (existing) {
      reset('goal', { goalId: existing.id })
      // The message follows that goal's unlock on the chain; unreadable chain: the plain message.
      const say = (us) => toast(duplicateText(t, existing, duplicateMessage('new', existing, us), (ms) => readyTimeText(ms, lang)))
      if (needsChainRead(existing)) getUnlockState(existing, address).then(say, () => say(null)); else say(null)
      return
    }
    if (giftFor) {
      // Call dibs on the server first: only a 200 creates the goal. 409 TAKEN or any failure creates nothing.
      setClaiming(true); setGiftErr(null)
      claimWish(giftFor.id, key).then(() => { setClaiming(false); makeGoal() })
        .catch((e) => { setClaiming(false); setGiftErr(e?.friendsError === 'TAKEN' ? 'taken' : 'fail') })
      return
    }
    makeGoal()
  }

  const tipVars = { amount: fmtNim(weekly, lang), date: fmtDate(deadline, lang) }
  const tip = weeklyFiat ? t('plan_tip', { ...tipVars, fiat: weeklyFiat }) : t('plan_tip_nofiat', tipVars)
  // Dibs 2.0 part 16: Dib says the weekly line. The tip is two sentences; the first (with the bold amount and date,
  // shown coral in the bubble) goes in Dib's bubble, the "may shift" sentence under it, muted. Split on the last bold
  // marker, which closes the date, in every language. Same numbers and words as the box before.
  const tipCut = tip.lastIndexOf('**') + 2
  const tipMain = tip.slice(0, tipCut) + '.'
  const tipShift = tip.slice(tipCut).replace(/^[.\s]+/, '')

  // v1.11.1 "Start unlocking by {date}" line under the timeline, when the goal date is SHOW_DAYS away or less.
  // showStartBy is the one switch part 2 flips to force it for an occasion. The start day never shows before today.
  const showStartBy = dDays <= SHOW_DAYS || Boolean(occ)
  const nowD = new Date(now)
  const todayMid = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate())
  const sbDay = startDayForDays(dDays, now)
  const sbShown = sbDay < todayMid ? todayMid : sbDay
  // {date} is the start day, shown in butter; the line is rendered with a marker in its place, then split so only
  // that part gets the span. goalDate is filled in normally. The marker never appears in the copy.
  const SB_MARK = '\u2063' // invisible separator, not used in any sb_plan string
  const sbParts = t('sb_plan', { date: SB_MARK, goalDate: fmtDate(deadline, lang) }).split(SB_MARK)

  return (
    <>
      <Header onBack={back} />
      <main className="screen gd-has-bar">
        <div className="plan-head">
          <BrandLogo brand={b} />
          <div className="plan-head-tx">
            <p className="plan-kick">{t(changing ? 'change_label' : 'plan_label')}</p>
            <h2 className="plan-title">{itemLabel(t, item)}</h2>
          </div>
        </div>
        {!changing && giftFor && !giftErr && <p className="plan-gift-line">{t('frd_gift_for_line', { name: giftFor.name })}</p>}
        {soldOut && (
          <>
            <Notice tone="info" title={t('so_tag')} sub={t('so_line')} />
            {key && regionKey && <NotifyRow product={productKey(key, regionKey)} label={`${b?.name || itemLabel(t, item)} (${t(`region_${regionKey}`)})`} compact />}
          </>
        )}
        <div className="plan-meta">
          <div><span>{t('about_region')}</span><b>{regionKey ? t(`region_${regionKey}`) : '-'}</b></div>
          <div><span>{t('about_delivered')}</span><b>{b?.delivers ? t(`delivers_${b.delivers}`) : '-'}</b></div>
        </div>
        <ChunkyCard as="section" className="plan-target">
          <span className="pt-label">{t('plan_target3')}</span>
          <div className="pt-num"><Num value={fmtNim(Math.round(targetShown), lang)} /><small>NIM</small></div>
          {estimated && <span className="pt-margin">{t('plan_margin_chip')}</span>}
          <dl className="pt-rows">
            <div><dt>{t('plan_row_price')}</dt><dd>{estimated ? '≈ ' : ''}{fmtUsd(item.usd, lang)} USD</dd></div>
            <div><dt>{t('plan_row_rate')}</dt><dd>{t('plan_rate_val', { rate: fmtUsd(prices.nimUsd, lang) })}</dd></div>
            {pct != null && (
              <div><dt>{t('plan_row_wallet')}</dt><dd>{fmtNim(balance, lang)} NIM · <span className="pt-pct">{pct}%</span></dd></div>
            )}
            {prices.live ? (
              ago && <div><dt>{t('plan_row_updated')}</dt><dd><i className="pt-dot" aria-hidden="true" />{ago}</dd></div>
            ) : (
              <div><dt>{t('plan_row_updated')}</dt><dd className="off"><i className="pt-dot off" aria-hidden="true" />{t('plan_rate_off3')}</dd></div>
            )}
          </dl>
        </ChunkyCard>
        <p className="plan-source"><InfoIcon />{t('plan_source')}</p>
        {changing ? (
          <ChunkyCard className="plan-change-sum"><p>{t('change_summary', { saved: fmtNim(savedNim(changing), lang), target: fmtNim(targetNim, lang) })}</p></ChunkyCard>
        ) : (
          <>
            {occ === 'gift' && <p className="occ-gift-line">{t('occ_gift_line')}</p>}
            <section className="plan-deadline">
              {usePreset ? (
                <>
                  <OccasionDateRow occ={occ} bday={bday} draft={bdayDraft} onDraft={draftBday} onCommit={commitBday}
                    onOther={() => setPreset(false)}
                    date={occ === 'holidays' ? fmtDate(holDate, lang) : bday ? fmtDate(localDate(bday), lang) : null}
                    weekly={t('plan_opt_week', { amount: fmtCompact(weekly, lang) })} />
                  {needDate && bdayBad && <p className="occ-date-min">{t('occ_date_min')}</p>}
                </>
              ) : (
                <>
                  <h3 className="plan-sec-h">{t('plan_by')}</h3>
                  <div className="plan-opts" role="group" aria-label={t('plan_by')}>
                    {OPTIONS.map((o) => {
                      const w = Math.ceil(targetNim / planWeeks(o.days))
                      const on = o.days === days
                      return (
                        <ChunkyButton key={o.key} variant="secondary" className={`plan-opt${on ? ' on' : ''}`} aria-pressed={on} onClick={() => setDays(o.days)}>
                          <span className="po-lab">{t(o.key)}</span>
                          <span className="po-wk">{t('plan_opt_week', { amount: fmtCompact(w, lang) })}</span>
                        </ChunkyButton>
                      )
                    })}
                  </div>
                </>
              )}
              {!needDate && (
                <>
                  <PlanTimeline days={dDays} left={t('plan_today')} right={fmtDate(deadline, lang)} />
                  {showStartBy && (
                    <p className="plan-startby">{sbParts[0]}<span className="sb-day">{fmtDate(sbShown, lang)}</span>{sbParts[1]}</p>
                  )}
                </>
              )}
            </section>
            {!needDate && (
              <DibSays className="plan-dib" layout="side" size={64} art={<Dib pose="plan" size={64} />}
                text={<><Bold text={tipMain} /><span className="plan-dib-shift">{tipShift}</span></>} />
            )}
          </>
        )}
        {(giftErr === 'taken' || giftErr === 'fail') && (
          <div ref={setGiftNotice} className="plan-gift-notice">
            {giftErr === 'taken' && (
              <Notice tone="info" title={t('frd_gift_taken_now')} actions={[{ label: t('frd_gift_back', { name: giftFor.name }), onClick: () => go('friendProfile', { id: giftFor.id }) }]} />
            )}
            {giftErr === 'fail' && <Notice tone="info" title={t('frd_gift_unreachable')} />}
          </div>
        )}
        {/* Dibs 2.0 part 16: the two facts in one chunky card (chart mint = earns, calendar butter = the wait). */}
        <ChunkyCard className="plan-facts">
          <div className="pf-row">
            <span className="pf-ico grow" aria-hidden="true"><Icon name="chart" size={20} stroke={2.2} /></span>
            <div><b>{t('plan_earns_t')}</b><span>{t('plan_earns_b', { pool: poolName() })}</span></div>
          </div>
          <div className="pf-row">
            <span className="pf-ico wait" aria-hidden="true"><Icon name="calendar" size={20} stroke={2.2} /></span>
            <div><b>{t('plan_wait_t', { min: 12, max: 24 })}</b><span>{t('plan_wait_b')}</span></div>
          </div>
        </ChunkyCard>
        {changing && taken && (
          <Notice tone="info" title={takenText} actions={[{ label: t('change_exists_open'), onClick: () => reset('goal', { goalId: taken.id }) }]} />
        )}
      </main>
      {/* Dibs 2.0 part 16: the fixed bottom bar, reusing the Goal details bar (so the toast lifts above it the same way). */}
      <div className="gd-bar">
        {changing
          ? <ChunkyButton variant="primary" size={56} className="gd-bar-btn cap" disabled={Boolean(taken) || soldOut} onClick={switchCard}><span>{t('change_cta')}</span><small>{t('change_cta_sub')}</small></ChunkyButton>
          : <ChunkyButton variant="primary" size={56} className="gd-bar-btn" disabled={claiming || giftErr === 'taken' || needDate || soldOut} onClick={create}>{claiming ? t('splash_loading') : t('plan_create')}</ChunkyButton>}
      </div>
    </>
  )
}
