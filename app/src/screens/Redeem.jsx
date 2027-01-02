import { useEffect, useState } from 'react'
import { useApp, useBlockBack } from '../App.jsx'
import { detailText, itemLabel, itemName } from '../lib/itemName.js'
import { BrandLogo, ErrorBox, FieldError, Header, Icon, Notice } from '../components/ui.jsx'
import { ChunkyButton, ChunkyCard } from '../components/chunky.jsx'
import { classify, lastLogText } from '../lib/errors.js'
import { getGoal, savedNim, updateGoal, createInstant, dropInstant, payLockFor } from '../lib/goals.js'
import { storedOrder, saveOrder, clearOrder } from '../lib/orders.js'
import { goalVersion } from '../lib/version.js'
import { worksLine, catalogBrands, itemSoldOut } from '../lib/brands.js'
import { findItem, refreshCatalog, catalogFromServer } from '../lib/catalog.js'
import { NotifyRow } from '../components/NotifyRow.jsx'
import { productKey } from '../lib/watch.js'
import { useCatalogReady } from '../lib/useCatalog.js'
import { goalCardIssue } from '../lib/availability.js'
import { CardIssue } from '../components/CardIssue.jsx'
import { host, isDemo, payInvoice } from '../lib/nimiq.js'
import { getUnlockState, settleGoal } from '../lib/unlockFlow.js'
import { SwitchPausedNotice, useSwitchGate } from '../components/SwitchPool.jsx'
import { invoiceMatchesPrice, parseInvoice } from '../lib/invoice.js'
import { usdToNim } from '../lib/price.js'
import { config } from '../lib/config.js'
import { api } from '../lib/api.js'
import { fmtInt, fmtNim, fmtUsd } from '../lib/format.js'
import { fmtFiatValue, pickFiat } from '../lib/fiatValue.js'
import { effectiveCurrency } from '../lib/currency.js'
import { goalBrand } from './Home.jsx'
import { readWallet } from '../components/ReadyState.jsx'

const EMAIL_KEY = 'dibs.email'

// BUG-03: a payment whose outcome is unknown stays locked across reloads until the shop confirms it.
const PENDING_KEY = 'dibs.pending'
const POLL_MS = 10_000
// The pay-lock read now lives in goals.js (payLockFor) so Redeem and dropInstant judge an in-flight payment the same
// way; the rule is unchanged. Redeem still writes and clears the lock below.
const readPayLock = (goalId) => payLockFor(goalId)
const clearPayLock = (goalId) => { try { if (readPayLock(goalId)) localStorage.removeItem(PENDING_KEY) } catch { /* ignore */ } }
// Same rule as the server (server/src/index.js, POST /api/redeem).
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || ''))

export default function Redeem({ goalId: goalIdProp, instant = false, brandKey = null, itemId = null }) {
  const { t, lang, address, prices, refreshBalance, back, go, reset, toast, refreshing } = useApp()
  const gate = useSwitchGate(address) // Switch pool (v1.9): the purchase's first step is paused while a switch is on
  const { loaded } = useCatalogReady() // 2.1.3: the catalogue loads after Home; wait for it before the redeem request
  // v2.1 "Get it now": in instant mode there is no saving goal. On entry we create the instant-buy record (kind
  // 'instant', status 'buying'), use its id as the goalId, and reuse the whole screen unchanged. Leaving before paying
  // drops the still-'buying' record so History never shows an empty "Bought now" (StrictMode's remount drops its twin
  // the same way). Everything below reads `goal` exactly as for a saving goal.
  const [instantId, setInstantId] = useState(null)
  // The instant-buy record needs the real catalogue item (the catalogue loads after Home, 2.1.3), so it is created once
  // the catalogue is in, not before. Until then the screen shows a loading state (below) and no order can be requested.
  useEffect(() => {
    if (!instant || !loaded || instantId) return undefined
    const item = itemId ? findItem(itemId) : null
    if (!item) return undefined
    const brand = catalogBrands().find((b) => b.key === brandKey) || null
    const nim = prices?.nimUsd ? Math.round(usdToNim(item.usd, prices.nimUsd)) : null
    const rec = createInstant(address, { item, brand, nimUsd: prices?.nimUsd ?? null, nim })
    setInstantId(rec.id)
    return () => dropInstant(address, rec.id)
  }, [loaded]) // eslint-disable-line react-hooks/exhaustive-deps
  const goalId = instant ? instantId : goalIdProp
  const goal = getGoal(address, goalId)
  const item = goal && findItem(goal.itemId)
  const [email, setEmail] = useState(() => { try { return localStorage.getItem(EMAIL_KEY) || '' } catch { return '' } })
  const [emailTouched, setEmailTouched] = useState(false) // the field error waits for the first blur
  // A pay lock left by an earlier session restores the locked state: order = { orderId } only, no invoice to pay. The
  // lock wins. Otherwise (resume checkout, 2.2.1) a stored order for this goal whose price lock is still live restores
  // the same invoice and countdown, so the user comes back to the same price from Home without asking the shop again.
  const [order, setOrder] = useState(() => { const l = readPayLock(goalId); if (l?.orderId) return { orderId: l.orderId, orderToken: l.orderToken || null }; return storedOrder(goalId, Date.now(), goal?.itemId) }) // { orderId, orderToken, invoice, sats, usd, expiresAt }
  // The order above came from storage (not a fresh request): the one mint rc_back line shows, only then. A stored order
  // for a card the goal no longer holds (Change card, 2.2.1) is not its order: storedOrder clears and ignores it.
  const [restored, setRestored] = useState(() => !readPayLock(goalId)?.orderId && !!storedOrder(goalId, Date.now(), goal?.itemId))
  const [invoice, setInvoice] = useState('')
  const [left, setLeft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [unknown, setUnknown] = useState(() => !!readPayLock(goalId))
  const [problem, setProblem] = useState(null) // ErrorKey
  const [refused, setRefused] = useState(false) // the shop refused the card at checkout (gone or sold out)

  // Countdown to the invoice expiry (Bitrefill locks the price for 30 minutes).
  useEffect(() => {
    if (!order?.expiresAt) return
    const tick = () => setLeft(Math.max(0, Math.round((Date.parse(order.expiresAt) - Date.now()) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [order])

  // The lock goes away once the goal is redeemed (only on a confirmed outcome or a redeemed goal).
  useEffect(() => { if (goal?.status === 'redeemed') clearPayLock(goalId) }, [goal?.status, goalId])
  // Resume checkout (2.2.1): when the price lock runs out, drop the stored order (the user gets a new price on
  // Continue). Same moment the "Get a new price" button appears, so leaving and returning never restores a dead price.
  // The expiry test matches `expired` below, from state declared here (config, left, unknown) so the hook runs before
  // the early returns.
  useEffect(() => { if (config.redeemMode === 'api' && left === 0 && !unknown) clearOrder(goalId) }, [left, unknown, goalId])

  // v2.1 "Get it now": once an order exists for an instant buy (an invoice was requested, or a pay lock restored one),
  // mark the record orderRequested so leaving Redeem keeps it: dropInstant then sees a payment may be attached and will
  // not delete it. Bookkeeping only; getInvoice and the payment path are unchanged.
  useEffect(() => { if (instant && order && goalId) updateGoal(address, goalId, { orderRequested: true }) }, [instant, order, goalId, address])

  // Get my card resumes from the chain: if NIM is still inactive or retired, the goal goes back to its unlock step.
  // Never while a payment is locked or an invoice is open (the payment may already have spent the NIM).
  useEffect(() => {
    // During a switch the chain shows inactive NIM that is not this goal's: never settle it (it would flip a ready goal
    // to unlocking), and the paused flag keeps settleGoal from moving the status even if it slips through.
    if (goal?.status !== 'ready' || readPayLock(goalId) || order || gate.paused) return undefined
    let live = true
    getUnlockState(goal, address).then((us) => {
      if (!live) return
      const { goal: g } = settleGoal(address, getGoal(address, goalId), us, { paused: gate.paused || gate.loading })
      if (g && g.status !== 'ready') reset('goal', { goalId })
    }).catch(() => { /* chain unreadable: the payment flow stays as it is */ })
    return () => { live = false }
  }, [goalId, gate.paused]) // eslint-disable-line react-hooks/exhaustive-deps

  // The shop is the truth: confirmed paid = goal redeemed, lock removed, go to Done.
  const lockedOrderId = unknown ? (readPayLock(goalId)?.orderId || order?.orderId || null) : null // the order paid with an unknown outcome
  const lockedToken = unknown ? (readPayLock(goalId)?.orderToken || order?.orderToken || null) : null
  const confirmed = (orderId, orderToken) => {
    updateGoal(address, goalId, { status: 'redeemed', payment: { orderId, orderToken: orderToken || null, at: new Date().toISOString(), outcome: 'confirmed' } })
    clearPayLock(goalId)
    clearOrder(goalId) // resume checkout (2.2.1): paid, so the stored locked price is gone
    refreshBalance()
    reset('done', { goalId })
  }
  const checkOrder = async (orderId, orderToken, alive = () => true) => {
    try {
      const o = await api.order(orderId, orderToken)
      if (alive() && (o?.status === 'complete' || o?.code)) { confirmed(orderId, orderToken); return true }
    } catch { /* not readable yet: keep the lock, try again */ }
    return false
  }
  useEffect(() => {
    if (!lockedOrderId) return
    let stop = false
    const alive = () => !stop
    checkOrder(lockedOrderId, lockedToken, alive)
    const id = setInterval(() => checkOrder(lockedOrderId, lockedToken, alive), POLL_MS)
    return () => { stop = true; clearInterval(id) }
  }, [lockedOrderId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Step 2, display only: the wallet's spendable NIM (this goal's saved NIM is in it), read once when the invoice shows.
  const [wallet, setWallet] = useState(null)
  useEffect(() => {
    if (!order?.invoice) { setWallet(null); return undefined }
    let live = true
    readWallet().then((n) => { if (live) setWallet(n) })
    return () => { live = false }
  }, [order?.invoice])

  useBlockBack(busy) // Android back waits while Nimiq Pay has the payment open

  // The catalogue loads after Home is fresh (2.1.3). Until it is in, findItem has no item: a restored Redeem would read
  // "card not available" and Continue would have nothing to order. Show a short loading state and keep Continue / Pay
  // out of reach; the instant record is created and the screen continues the moment the catalogue lands. A genuinely
  // withdrawn card (loaded, no item) still falls through to the existing "not available" and SRV_DOWN handling below.
  if (!loaded || (instant && !goal)) {
    return <><Header onBack={back} /><main className="screen"><p className="sub">{t('loading_short')}</p></main></>
  }

  if (!goal) return null // a card gone from the catalogue still renders: it shows the "not available" choices
  const apiMode = config.redeemMode === 'api'
  const current = apiMode ? order?.invoice || '' : invoice
  const parsed = parseInvoice(current)
  const expired = apiMode && left === 0 && !unknown // while locked, a new price must not drop the order being checked
  const locked = unknown || !!readPayLock(goal.id)
  // The order's USD: the shop's price asked again at checkout, or (shop not read) the invoice's sats at the BTC price.
  // Never the catalogue's price: what is paid is the invoice, and the USD shown must match it.
  const orderUsd = order?.usd ?? (order?.sats && prices?.btcUsd ? (order.sats / 1e8) * prices.btcUsd : null)
  // In API mode the server tells us the exact sats; in manual mode we compare with the BTC price.
  const check = parsed
    ? apiMode && order?.sats
      ? { ok: Math.abs(parsed.sats - order.sats) <= 1, invoiceUsd: orderUsd }
      : prices?.btcUsd ? invoiceMatchesPrice({ sats: parsed.sats, btcUsd: prices.btcUsd, expectedUsd: goal.usd }) : null
    : null
  // BUG-08a, display only: the invoice's own USD (the server's quote for this invoice, or its sats at the BTC price
  // in manual mode), in NIM at today's rate. Nimiq Pay does the real conversion, so it reads "about".
  const invoiceUsd = apiMode ? orderUsd : check?.invoiceUsd ?? null
  const payNim = parsed && invoiceUsd != null && prices?.nimUsd ? usdToNim(invoiceUsd, prices.nimUsd) : null
  const emailBad = !emailOk(email)
  // Display only. The invoice asks more NIM than the goal saved: say so before Nimiq Pay opens (the extra comes from
  // the wallet; Nimiq Pay still confirms the real amount). And which accounts the card works with, with Change card.
  const saved = savedNim(goal)
  const priceUp = payNim != null && !expired && !locked && (!check || check.ok) && payNim > saved
  const works = goalVersion(goal).worksWith

  // Card no longer available (catalogue check at launch, or the shop's answer at checkout): the same message and
  // choices as on the goal, instead of a generic error. Never while a payment outcome is unknown or an invoice exists.
  // soldOut also catches an instant buy (no saving goal, so goalCardIssue is null) whose card went out of stock: a
  // sold-out card is never buyable, so the Pay bar is hidden before any order is requested.
  const soldOut = catalogFromServer() && itemSoldOut(item)
  const unavailable = !unknown && !order && (refused || !item || soldOut || Boolean(goalCardIssue(goal)))
  // The phone-only watch list key for this card (the 409 Notify row); null for an old goal with no brand key.
  const soProduct = goal?.brandKey ? productKey(goal.brandKey, goal.region) : null
  const soLabel = goal ? `${goal.brandName || ''}${goal.region ? ` (${t(`region_${goal.region}`)})` : ''}` : ''

  const getInvoice = async () => {
    setError(null)
    if (unavailable) return
    if (emailBad) { setEmailTouched(true); return }
    try { localStorage.setItem(EMAIL_KEY, email) } catch { /* ignore */ }
    setBusy(true)
    try {
      const o = await api.createOrder(item.id, email)
      saveOrder(goalId, o, Date.now(), goal.itemId) // resume checkout (2.2.1): keep the locked price (with the card it is for) so leaving Redeem survives
      setRestored(false)
      setOrder(o)
    } catch (e) {
      const key = classify(e, 'invoice')
      // Was the card withdrawn or sold out since launch? The shop says so (409 out of stock, 400 unknown item),
      // or a fresh read of the catalogue does.
      const shopRefused = e.apiError === 'SHOP_OUT_OF_STOCK' || /unknown item/i.test(e.message || '')
      if (key !== 'SRV_DOWN') await refreshCatalog()
      if (shopRefused || goalCardIssue(getGoal(address, goalId))) { setRefused(true); return }
      if (isDemo() && !e.apiError?.match(/^(SHOP_LIMIT|SRV_DOWN)$/)) {
        // Demo wallet with no Bitrefill credentials: fake a 30-minute invoice so the flow can be walked. Saved too
        // (resume checkout, 2.2.1), so the restore and Home-row flow can be exercised in demo mode.
        const sats = Math.round((goal.usd / (prices?.btcUsd || 80000)) * 1e8)
        const demoOrder = { orderId: 'demo-' + Date.now(), invoice: 'lnbc' + sats * 10 + 'n1' + 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'.repeat(3), sats, usd: goal.usd, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString() }
        saveOrder(goalId, demoOrder, Date.now(), goal.itemId)
        setRestored(false)
        setOrder(demoOrder)
      } else if (key === 'RATE_LIMIT') {
        toast(t('err_RATE_LIMIT_toast'))
      } else {
        setProblem(key)
      }
    } finally {
      setBusy(false)
    }
  }

  const pay = async () => {
    // Never pay while an earlier payment for this goal may have gone through, even with a new invoice.
    if (readPayLock(goal.id)) { setUnknown(true); return }
    setError(null)
    setBusy(true)
    try {
      // Demo wallet only: tells the fake wallet how much NIM to deduct.
      const toPay = isDemo() ? `${current}#nim=${usdToNim(goal.usd, prices?.nimUsd || config.fallbackNimUsd)}` : current
      const res = await payInvoice(toPay)
      updateGoal(address, goal.id, { status: 'redeemed', payment: { ...res, orderId: order?.orderId || null, orderToken: order?.orderToken || null, at: new Date().toISOString() } })
      clearOrder(goal.id) // resume checkout (2.2.1): paid, drop the stored locked price
      refreshBalance()
      reset('done', { goalId: goal.id })
    } catch (e) {
      const key = classify(e, 'pay')
      if (key === 'PAY_CANCELLED') toast(t('err_PAY_CANCELLED_toast'))
      else if (key === 'PAY_DUPLICATE') {
        // Already paid: never pay again, go and wait for the code.
        toast(t('err_PAY_DUPLICATE_toast'))
        updateGoal(address, goal.id, { status: 'redeemed', payment: { orderId: order?.orderId || null, orderToken: order?.orderToken || null, at: new Date().toISOString() } })
        clearPayLock(goal.id)
        clearOrder(goal.id) // resume checkout (2.2.1): already paid, drop the stored locked price
        reset('done', { goalId: goal.id })
      } else if (key === 'PAY_UNKNOWN') {
        // Never call pay again for this invoice. Remember it so a reload keeps the lock.
        setUnknown(true)
        try { localStorage.setItem('dibs.pending', JSON.stringify({ kind: 'pay', goalId: goal.id, orderId: order?.orderId || null, orderToken: order?.orderToken || null, outcome: 'unknown', at: new Date().toISOString() })) } catch { /* ignore */ }
      } else setProblem(key)
    } finally {
      setBusy(false)
    }
  }

  const demoInvoice = () => setInvoice('lnbc' + Math.round((goal.usd / (prices?.btcUsd || 100000)) * 1e8 * 10) + 'n1' + 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'.repeat(3))
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

  return (
    <>
      <Header onBack={back} />
      <main className={`screen${!unavailable ? ' gd-has-bar' : ''}`}>
        {apiMode && !unavailable ? (
          <h2 className="title pay-title"><span className="pay-title-1">{t('redeem_title1')}</span>{' '}<span className="pay-title-2">{itemName(t, goal)}</span></h2>
        ) : (
          <h2 className="title">{t('redeem_title', { name: itemName(t, goal) })}</h2>
        )}

        {unavailable ? (
          <CardIssue goal={goal} force />
        ) : apiMode ? (
          <>
            {/* Steps: 1 Receipt until an order exists, 2 Pay once it does (and while locked or expired). The last node
                (Your code) is butter with the gift until it is done. Same step logic as before, display only. */}
            <ol className="pay2-path" aria-hidden="true">
              {[t('redeem_step_receipt'), t('redeem_step_pay'), t('redeem_step_code')].map((label, i) => {
                const n = i + 1
                const current = order ? 2 : 1
                const state = n < current ? 'done' : n === current ? 'now' : 'next'
                const code = n === 3 && state !== 'done'
                return (
                  <li key={n} className={`pay2-step is-${state}${code ? ' is-code' : ''}`}>
                    <span className="pay2-node">{state === 'done' ? <Icon name="check" size={20} stroke={3} /> : code ? <Icon name="gift" size={18} stroke={2.4} /> : n}</span>
                    <span className="pay2-lab">{label}</span>
                  </li>
                )
              })}
            </ol>

            {/* The card, its price, and Change card (hidden while a payment is locked). */}
            <ChunkyCard as="section" className="pay2-card">
              <div className="pay2-card-row">
                {(() => {
                  const brand = goalBrand(goal)
                  const name = (goal.brandName || brand.name || '').replace(/ gift card$/i, '')
                  return (
                    <div className="pay2-brand">
                      <BrandLogo brand={brand} className="pay2-logo" />
                      <div className="pay2-brand-txt">
                        <b className="pay2-brand-name">{name}</b>
                        <span className="pay2-brand-sub">{detailText(t, goal)} · {t(`region_${goalVersion(goal).region}`)}</span>
                      </div>
                    </div>
                  )
                })()}
                <div className="pay2-card-right">
                  <b className="pay2-price">{fmtUsd(orderUsd ?? goal.usd, lang)} USD</b>
                  {!locked && !instant && <ChunkyButton variant="secondary" className="pay2-change" onClick={() => go('catalog', { changeFor: goal.id })}>{t('avail_change')}</ChunkyButton>}
                </div>
              </div>
            </ChunkyCard>

            {/* Step 1: the email for the receipt. The section title sits outside the field. */}
            {!order && (
              <>
                <label htmlFor="email" className="pay2-sec-h">{t('redeem_email')}</label>
                <div className="pay2-email">
                  <svg className="pay2-email-ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 7l8.5 6 8.5-6" /></svg>
                  <input id="email" className={`email${emailTouched && emailBad ? ' bad' : ''}`} type="email" inputMode="email" autoComplete="email" value={email}
                    aria-invalid={emailTouched && emailBad} aria-describedby={emailTouched && emailBad ? 'email-err' : undefined}
                    onChange={(e) => setEmail(e.target.value)} onBlur={() => setEmailTouched(true)} placeholder="you@example.com" />
                </div>
                {emailTouched && emailBad && <div id="email-err"><FieldError>{t('redeem_email_bad')}</FieldError></div>}
                <p className="pay2-email-why">{t('redeem_email_why')}</p>
              </>
            )}

            {/* Resume checkout (2.2.1): a mint reassurance line, only when the order was restored from storage. */}
            {restored && order?.invoice && !expired && <div className="rc-back"><Icon name="check" size={16} stroke={3} />{t('rc_back')}</div>}
            {/* Step 2: You pay. One total, where it comes from in the inner-list style, and the price lock. */}
            {order?.invoice && !expired && (
              <ChunkyCard as="section" className="pay2-you">
                <div className="pay2-total">
                  <span className="pay2-total-main"><b>{payNim != null ? fmtNim(payNim, lang) : '—'}</b><span className="pay2-total-unit">NIM</span></span>
                  {payNim != null && (() => {
                    const fiat = prices?.live ? pickFiat(prices.rates, effectiveCurrency(host.fiat())) : null
                    const approx = fmtFiatValue(payNim, fiat, lang)
                    return approx ? <span className="pay2-approx">≈ {approx}</span> : null
                  })()}
                </div>
                <div className="pay2-rows">
                  <div><span>{t('redeem_row_price')}</span><b>{fmtUsd(invoiceUsd ?? orderUsd ?? goal.usd, lang)} USD</b></div>
                  {payNim != null && <div><span>{t('redeem_row_saved')}</span><b>{fmtNim(Math.min(saved, payNim), lang)} NIM</b></div>}
                  {priceUp && <div className="extra"><span>{t('redeem_row_wallet')}</span><b>+{fmtNim(payNim - saved, lang)} NIM</b></div>}
                  <div className="receipt"><span>{t('redeem_row_receipt')}</span><b>{email}</b></div>
                </div>
                {priceUp && <p className="pay2-moved">{t('redeem_price_moved')}</p>}
                {left != null && (
                  <p className="pay2-lock">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7.5V12l3 2" /></svg>
                    <span className="countdown">{t('redeem_expires', { time: mmss(left) })}</span>
                  </p>
                )}
              </ChunkyCard>
            )}
            {expired && <Notice tone="info" title={t('err_PAY_EXPIRED_title')} sub={t('err_PAY_EXPIRED_sub')} safe={t('safe_nothingCharged')} />}
          </>
        ) : (
          <section className="card">
            <p className="sub">{t('redeem_manual')}</p>
            <a className="btn ghost small" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }} href={item.shopUrl} target="_blank" rel="noreferrer">{t('redeem_open')}</a>
            <label htmlFor="inv" className="sub">{t('redeem_paste')}</label>
            <textarea id="inv" className="invoice" value={invoice} onChange={(e) => setInvoice(e.target.value)} placeholder="lnbc…" />
            {isDemo() && <button type="button" className="btn ghost small" onClick={demoInvoice}>Demo invoice</button>}
          </section>
        )}

        {current && !parsed && <div className="err">{t('redeem_bad')}</div>}
        {check && !apiMode && (
          <div className={check.ok ? 'ok' : 'err'}>
            {t('redeem_check', { usd: fmtUsd(check.invoiceUsd, lang), price: fmtUsd(goal.usd, lang) })}
            {!check.ok && <><br />{t('redeem_mismatch')}</>}
          </div>
        )}
        {check && apiMode && !check.ok && <div className="err">{t('redeem_mismatch')}</div>}
        {unknown && (
          <Notice tone="stop" title={t('err_PAY_UNKNOWN_title')} sub={t('err_PAY_UNKNOWN_sub')}
            safe={lockedOrderId ? t('err_PAY_UNKNOWN_safe', { order: lockedOrderId.slice(0, 8), seconds: POLL_MS / 1000 }) : null} safeTone="r"
            actions={[
              // Check now asks the shop. Without an order id (manual mode) there is nothing to poll: keep the old hand-off to Done.
              { label: t('err_PAY_UNKNOWN_action'), onClick: () => {
                if (lockedOrderId) { checkOrder(lockedOrderId); return }
                updateGoal(address, goal.id, { status: 'redeemed', payment: { orderId: null, at: new Date().toISOString(), outcome: 'unknown' } }); clearPayLock(goal.id); reset('done', { goalId: goal.id })
              } },
              ...(lockedOrderId ? [{ label: t('err_PAY_UNKNOWN_action2'), onClick: () => { navigator.clipboard?.writeText(lockedOrderId); toast(t('err_copied')) } }] : []),
            ]} />
        )}
        {problem === 'SHOP_LIMIT' || problem === 'SHOP_OUT_OF_STOCK' ? (
          <Notice tone="info" title={t(`err_${problem}_title`)} sub={t(`err_${problem}_sub`)} safe={t('safe_nothingCharged')} />
        ) : problem === 'SRV_DOWN' || problem === 'NO_CREDENTIALS' ? (
          <Notice tone="info" title={t('err_NO_CREDENTIALS_title')} sub={t('err_NO_CREDENTIALS_sub')} safe={t('safe_nothingCharged')}
            actions={[{ label: t('err_GENERIC_action'), onClick: () => { setProblem(null); getInvoice() } }]} />
        ) : problem === 'PAY_SWAP_UNAVAILABLE' ? (
          // Nimiq Pay's swap refused to start (2.2.1): nothing was sent. The order and the Pay bar stay under the
          // notice; Try again clears the problem (same order and lock), Copy details copies the last log as the generic
          // notice does. The instant wording adds the USDT hint; a saved goal keeps its "choose NIM" hint true.
          <Notice tone="info" title={t('err_PAY_SWAP_UNAVAILABLE_title')} sub={t(goal?.kind === 'instant' ? 'err_PAY_SWAP_UNAVAILABLE_sub' : 'err_PAY_SWAP_UNAVAILABLE_sub_saved')} safe={t('safe_nothingSent')}
            actions={[{ label: t('err_GENERIC_action'), onClick: () => setProblem(null) }, { label: t('err_GENERIC_action2'), onClick: () => { navigator.clipboard?.writeText(lastLogText()); toast(t('err_copied')) } }]} />
        ) : problem ? (
          <Notice tone="info" title={t('err_GENERIC_title')} sub={t('err_GENERIC_sub')} safe={t('safe_nothingSent')}
            actions={[{ label: t('err_GENERIC_action2'), onClick: () => { navigator.clipboard?.writeText(lastLogText()); toast(t('err_copied')) } }]} />
        ) : null}
        {/* Sold out at checkout (409): the same Notify row as the sheet, off by default, under the notice. */}
        {problem === 'SHOP_OUT_OF_STOCK' && soProduct && <NotifyRow product={soProduct} label={soLabel} compact />}
        {!unknown && !problem && <ErrorBox error={error} />}

        {/* API: the two trust notes, above the button. Manual mode keeps its own refund line and summary. */}
        {apiMode && !unavailable ? (
          <>
            {order?.invoice && !expired && !locked && wallet != null && payNim != null && wallet < payNim && (
              <div className="ct-band" role="status">
                <p>{t('ct_pay_short', { w: fmtNim(wallet, lang), need: fmtNim(payNim, lang) })}</p>
                <p className="ct-band-sub">{t('ct_pay_short_sub')}</p>
              </div>
            )}
            {order?.invoice && !expired && <p className="pay2-note"><Icon name="info" size={18} /><span>{t('redeem_pay_nim')}</span></p>}
            <div className="pay2-trust">
              <span className="pay2-trust-ic" aria-hidden="true"><Icon name="shield" size={16} /></span>
              <p>{t('redeem_source')}</p>
            </div>
          </>
        ) : !unavailable ? (
          <>
            <p className="small">{t('redeem_refund')}</p>
            {priceUp && (
              <Notice tone="info" title={t('err_PAY_PRICE_CHANGED_title')}
                sub={t('err_PAY_PRICE_CHANGED_sub', { usd: fmtUsd(invoiceUsd, lang), nim: fmtNim(payNim, lang), saved: fmtNim(saved, lang), extra: fmtNim(payNim - saved, lang) })}>
                <div className="pc-rows">
                  <div><span>{t('err_PAY_PRICE_CHANGED_rowSaved')}</span><b>{fmtNim(saved, lang)} NIM</b></div>
                  <div><span>{t('err_PAY_PRICE_CHANGED_rowWallet')}</span><b>{fmtNim(payNim - saved, lang)} NIM</b></div>
                  <div><span>{t('err_PAY_PRICE_CHANGED_rowPay')}</span><b>{fmtNim(payNim, lang)} NIM</b></div>
                </div>
              </Notice>
            )}
            {payNim != null && !expired && !locked && (!check || check.ok) && (
              <div className="pay-sum" role="status">
                <b>{t('redeem_pay_about', { nim: fmtNim(payNim, lang), usd: fmtUsd(invoiceUsd, lang) })}</b>
                <span className="small pay-nim">{t('redeem_pay_nim')}</span>{/* Nimiq Pay may ask NIM or USDT: Dibs cannot preselect NIM */}
              </div>
            )}
          </>
        ) : null}

        {gate.paused && !unavailable && <SwitchPausedNotice gate={gate} which="other" />}
      </main>
      {/* Dibs 2.0 part 18: the main button in a fixed bottom bar (reusing the Goal details bar, so the toast lifts above
          it). Same label per step, same disabled expression and onClick as before; only the element changed. */}
      {!unavailable && <div className="gd-bar">
        {expired ? (
          <ChunkyButton variant="primary" size={56} className="gd-bar-btn pay2-btn" disabled={busy} onClick={() => { setOrder(null); setLeft(null) }}>{t('err_PAY_EXPIRED_cta')}</ChunkyButton>
        ) : apiMode && !order ? (
          <ChunkyButton variant="primary" size={56} className="gd-bar-btn pay2-btn" disabled={busy || emailBad || gate.paused || refreshing} onClick={getInvoice}>{busy ? t('loading_short') : t('redeem_continue')}</ChunkyButton>
        ) : (
          <ChunkyButton variant="primary" size={56} className="gd-bar-btn pay2-btn" disabled={busy || !parsed || locked || (check && !check.ok) || gate.paused || refreshing} onClick={pay}>
            {busy ? t('redeem_paying') : locked ? t('err_PAY_UNKNOWN_cta') : apiMode ? t('redeem_pay_btn', { nim: fmtNim(payNim, lang) }) : t('redeem_pay')}
          </ChunkyButton>
        )}
      </div>}
    </>
  )
}
