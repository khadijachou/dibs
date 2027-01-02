import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { itemLabel, localName } from '../lib/itemName.js'
import { BrandLogo, Header, Icon } from '../components/ui.jsx'
import { ChunkyButton, ChunkyCard, DibSays } from '../components/chunky.jsx'
import { Dib } from '../components/Dib.jsx'
import { listGoals } from '../lib/goals.js'
import { markDailyOpen } from '../lib/quests.js'
import { boughtGoals } from '../lib/profileStats.js'
import { buildTimeline, shortHash } from '../lib/history.js'
import { fmtDate, fmtEarned, fmtNim } from '../lib/format.js'
import { goalBrand } from './Home.jsx'
import { dayKey } from '../lib/xp.js'
import { BADGE, UNLOCK_TITLE, dayDeposits, fmtTime, foldHistoryRewards } from './historyView.js'
import { steps, stepsByDay, useEarnLog } from '../lib/earnLog.js'
import { labSample } from '../lib/labSample.js'
import { getInbox } from '../lib/chipIn.js'
import { getThanks } from '../lib/together.js'
import { friendInfo } from '../lib/friends.js'
import { brandByKey } from '../components/FriendsParts.jsx'
import { FriendAvatar } from '../components/Avatar.jsx'

const EXPLORER = 'https://nimiq.watch/#'
const CHIPS = [['all', 'po_chip_all'], ['dep', 'po_chip_dep'], ['rw', 'po_chip_rw'], ['cards', 'po_chip_cards']]
const RW_PAGE = 10, RW_MORE = 20 // Rewards filter: 10 days, then 20 more each time
// Dibs 2.0 part 10: the 22 px kind badge on a 44 px logo. Deposit a mint coin, card bought a coral gift, a card change
// the swap arrows; move / withdraw / unlock keep their glyph (historyView.js BADGE) on a track-coloured badge.
const BADGE_ICON = {
  deposit: <Icon name="coins" size={13} stroke={2.4} />,
  purchase: <Icon name="gift" size={12} stroke={2.4} />,
  change: <Icon name="swap" size={11} stroke={3} />,
}
const badgeKind = (type) => (type === 'deposit' ? 'dep' : type === 'purchase' ? 'card' : 'other')

export default function History({ focus, brand = null }) {
  const { t, lang, address, toast, go } = useApp()
  const sample = labSample() // Lab-only sample for the reward rows (null in every normal run)
  // Home's "See all" opens History on Your cards; the update sheet opens it on the Rewards filter; a collection stamp
  // opens it on Your cards filtered to one brand.
  const cardsRef = useRef(null)
  useEffect(() => { if (focus === 'cards' || brand) cardsRef.current?.scrollIntoView({ block: 'start' }) }, [focus, brand])
  useEffect(() => { markDailyOpen({ k: 'history' }, listGoals(address)) }, [address]) // daily quest: Look at your History
  const [filter, setFilter] = useState(focus === 'rewards' ? 'rw' : 'all')
  const [openId, setOpenId] = useState(null) // one action row open at a time; a second tap closes it
  const [shownRw, setShownRw] = useState(RW_PAGE)

  const goals = sample?.goals ?? listGoals(address)
  const realLog = useEarnLog(address)
  const log = sample?.log ?? realLog
  const goalById = new Map(goals.map((g) => [g.id, g]))
  const cards = boughtGoals(goals).filter((g) => !brand || g.brandKey === brand).sort((a, b) => String(b.payment?.at || b.createdAt).localeCompare(String(a.payment?.at || a.createdAt)))
  const cardName = (c) => `${itemLabel(t, c)}${c.region ? ` · ${t(`region_${c.region}`)}` : ''}`
  const timeline = buildTimeline(goals, (g) => itemLabel(t, g), (s) => localName(t, s, { title: true }), cardName)
  // Chip in (v2.2): a friend's chip-in that has arrived (in the wallet, not yet added to the goal) shows its own History
  // row, cp_hist. Once added it becomes a normal deposit row (with the friend's avatar on the goal screen). No tx link.
  const chipEvents = sample ? [] : getInbox().filter((e) => !e.added && goalById.has(e.goalId)).map((e) => ({
    id: `cp-${e.hash}`, type: 'chip', at: e.at, nim: e.nim, goalId: e.goalId,
    goal: itemLabel(t, goalById.get(e.goalId)), name: friendInfo(e.friendId)?.name || t('frd_title'),
  }))
  // Together (v2.2.2): a thanks the user received for a chip in they sent (lib/together.js, kept on the phone). Its own
  // History row: the owner's avatar with a heart badge, no amount, no tx. The owner and brand are read from the notice.
  const thanksEvents = sample ? [] : getThanks().map((e) => ({
    id: `tg-${e.id}`, type: 'thanks', at: e.at, ownerId: e.ownerId, brandKey: e.brandKey, message: e.message || '',
  }))
  const events = [...timeline, ...chipEvents, ...thanksEvents].sort((a, b) => String(b.at).localeCompare(String(a.at)))

  // Rewards: one row a day at most (lib/earnLog.js stepsByDay), with the day's amount, the note time and the note's pool.
  const rewardDays = stepsByDay(steps(log?.points || []))
  const rewardByDay = new Map(rewardDays.map((r) => [r.day, r]))

  // Action events grouped by local day (newest first).
  const today = dayKey(Date.now())
  const yesterday = dayKey(new Date().setDate(new Date().getDate() - 1))
  const days = []
  for (const e of events) {
    const k = dayKey(Date.parse(e.at))
    if (days.at(-1)?.key !== k) days.push({ key: k, at: e.at, events: [] })
    days.at(-1).events.push(e)
  }
  const actionByDay = new Map(days.map((d) => [d.key, d]))
  const dayLabelFor = (key, at) => (key === today ? t('hist_today') : key === yesterday ? t('hist_yesterday') : fmtDate(at, lang))

  const eventMatch = (e) => (filter === 'dep' ? e.type === 'deposit' : filter === 'cards' ? (e.type === 'purchase' || e.type === 'change') : true)

  // The sections to render for the active filter.
  let sections
  if (filter === 'rw') {
    sections = rewardDays.slice(0, shownRw).map((r) => ({ kind: 'day', key: r.day, at: r.at, events: [], reward: r }))
  } else if (filter === 'all') {
    const allKeys = [...new Set([...days.map((d) => d.key), ...rewardDays.map((r) => r.day)])].sort((a, b) => b.localeCompare(a))
    const folded = foldHistoryRewards(allKeys.map((key) => ({ key, hasAction: actionByDay.has(key), rewardNim: rewardByDay.get(key)?.nim || 0 })), { today, yesterday })
    sections = folded.map((it) => (it.type === 'gap'
      ? { kind: 'gap', n: it.n, nim: it.nim }
      : { kind: 'day', key: it.key, at: actionByDay.get(it.key)?.at ?? rewardByDay.get(it.key)?.at, events: actionByDay.get(it.key)?.events || [], reward: it.reward ? rewardByDay.get(it.key) : null }))
  } else {
    sections = days.map((d) => ({ kind: 'day', key: d.key, at: d.at, events: d.events.filter(eventMatch), reward: null })).filter((s) => s.events.length > 0)
  }
  const noHistory = events.length === 0 && rewardDays.length === 0

  const title = (e) => {
    if (e.type === 'chip') return t('cp_hist', { name: e.name, amount: fmtNim(e.nim, lang) })
    if (e.type === 'deposit') return t('hist_deposit')
    if (e.type === 'move') return t('hist_move', { from: e.from, to: e.to })
    if (e.type === 'unlock') return t(UNLOCK_TITLE[e.step] || 'hist_unlock_started')
    if (e.type === 'withdraw') return t('hist_withdraw')
    if (e.type === 'kept') return t('row_kept')
    if (e.type === 'change') return t('hist_card_changed')
    return t(e.instant ? 'hist_bought_now' : 'hist_purchase')
  }
  const copy = (h) => { navigator.clipboard?.writeText(h); toast(t('err_copied')) }
  const keep = (ev) => ev.stopPropagation()

  const rowBody = (e) => {
    const g = goalById.get(e.goalId)
    const badge = e.type === 'chip' ? <Icon name="gift" size={13} stroke={2.5} /> : (BADGE_ICON[e.type] ?? (BADGE[e.type] ?? BADGE.withdraw))
    return (
      <>
        <span className="tl-logo" aria-hidden="true">
          {g ? (
            <>
              <span className="tl-logo-img"><BrandLogo brand={goalBrand(g)} /></span>
              <span className={`tl-badge k-${badgeKind(e.type)}`}>{badge}</span>
            </>
          ) : <span className="tl-ic">{e.type === 'change' ? <Icon name="swap" size={20} stroke={3} /> : (BADGE[e.type] ?? BADGE.withdraw)}</span>}
        </span>
        <span className="tl-main">
          <b>{title(e)}</b>
          {e.type === 'change' ? <span className="tl-goal">{e.from} → {e.to}</span>
            : e.type !== 'move' && <span className="tl-goal">{e.goal}</span>}
        </span>
        <span className="tl-end">
          {e.pending ? <span className="tl-amt tl-pending">{t('redeem_continue')} ›</span>
            : e.type !== 'change' && e.type !== 'chip' && <span className="tl-amt">{e.type === 'deposit' ? '+' : e.type === 'kept' ? '−' : ''}{fmtNim(e.nim, lang)} NIM</span>}
          <span className="tl-time">{fmtTime(e.at, lang)}</span>
        </span>
      </>
    )
  }
  const details = (e) => (
    <div className="tl-details" id={`tl-d-${e.id}`}>
      {e.type === 'change' ? <span className="tl-meta">{t('hist_card_changed_meta')}</span> : (
        <>
          {e.type === 'purchase' && <span className="tl-meta">{t('hist_payment_ref')}</span>}
          <button type="button" className="tl-tx" aria-label={t('hist_copy_tx')} onClick={(ev) => { keep(ev); copy(e.tx) }}>
            {shortHash(e.tx)} · {t('hist_copy')}
          </button>
          {e.type !== 'purchase' && (
            <a className="tl-link" href={`${EXPLORER}${e.tx}`} target="_blank" rel="noopener noreferrer" onClick={keep}>
              {t('hist_view_tx')} <span aria-hidden="true">↗</span>
            </a>
          )}
        </>
      )}
    </div>
  )

  // A reward row (v1.10): a mint sparkle, "Rewards", the pool kept with the note, the day's amount and the note time.
  // It does not open; a tap goes to the Rewards page. No sentence, no hash, no explorer link.
  const rewardRow = (r) => (
    <li key={`rw-${r.day}`} className="tl-row reward po-rw-row">
      <button type="button" className="tl-btn" onClick={() => go('poolRewards')}>
        <span className="tl-logo" aria-hidden="true"><span className="tl-ic po-rw-ic"><Icon name="sparkle" size={18} /></span></span>
        <span className="tl-main"><b>{t('po_row')}</b>{r.pool && <span className="tl-goal">{r.pool}</span>}</span>
        <span className="tl-end"><span className="tl-amt po-rw-amt">{fmtEarned(r.nim, lang)} NIM</span><span className="tl-time">{fmtTime(r.noteAt, lang)}</span></span>
      </button>
    </li>
  )

  // A thanks row (v2.2.2, friend side): the owner's avatar with a coral heart badge, "{name} said thanks", "Chip in to
  // {brand}", the message in a chat bubble when present, then the mint "Thanks" tag and the time. No amount, no tx.
  const thanksRow = (e) => {
    const owner = friendInfo(e.ownerId)
    const name = (owner && owner.name) || t('frd_title')
    const brand = brandByKey(e.brandKey)?.name || ''
    return (
      <li key={e.id} className="tl-row thanks">
        <div className="tl-btn static">
          <span className="tl-logo" aria-hidden="true">
            <span className="tl-logo-img tg-hav"><FriendAvatar avatar={owner?.avatar} name={name} size={44} frame={owner?.look?.frame} /></span>
            <span className="tl-badge tg-hbadge"><Icon name="heart" size={12} stroke={2.8} /></span>
          </span>
          <span className="tl-main">
            <b>{t('tg_hist', { name })}</b>
            <span className="tl-goal">{t('tg_hist_for', { brand })}</span>
            {e.message && <span className="tg-hmsg">“{e.message}”</span>}
          </span>
          <span className="tl-end"><span className="tg-htag">{t('tg_hist_tag')}</span><span className="tl-time">{fmtTime(e.at, lang)}</span></span>
        </div>
      </li>
    )
  }

  const actionRow = (e) => {
    if (e.type === 'thanks') return thanksRow(e)
    // v2.1: a pending "Bought now" row (an instant buy left mid-payment) taps back into Redeem for that record, where
    // the existing lock / polling / confirm logic resolves it, exactly as Get my card does for a saving goal.
    if (e.pending) {
      return (
        <li key={e.id} className="tl-row purchase pending">
          <button type="button" className="tl-btn" onClick={() => go('redeem', { goalId: e.goalId })}>{rowBody(e)}</button>
        </li>
      )
    }
    const openable = e.type === 'change' || !!e.tx
    const open = openable && openId === e.id
    return (
      <li key={e.id} className={`tl-row ${e.type}${open ? ' open' : ''}`}>
        {openable
          ? <button type="button" className="tl-btn" aria-expanded={open} aria-controls={open ? `tl-d-${e.id}` : undefined} onClick={() => setOpenId(open ? null : e.id)}>{rowBody(e)}</button>
          : <div className="tl-btn static">{rowBody(e)}</div>}
        {open && details(e)}
      </li>
    )
  }

  const daySection = (s) => {
    const added = dayDeposits(s.events)
    // Rows for the day, newest first by time, with the reward row placed by its note time.
    const rows = [
      ...s.events.map((e) => ({ ms: Date.parse(e.at), node: actionRow(e) })),
      ...(s.reward ? [{ ms: s.reward.noteAt, node: rewardRow(s.reward) }] : []),
    ].sort((a, b) => b.ms - a.ms)
    return (
      <section key={s.key} className="tl-day-sec">
        <div className="tl-day-head">
          <h3 className="tl-day">{dayLabelFor(s.key, s.at)}</h3>
          {added > 0 && <span className="tl-day-sum">{t('hist_day_added', { nim: fmtNim(added, lang) })}</span>}
        </div>
        <ol className="timeline">{rows.map((r) => r.node)}</ol>
      </section>
    )
  }

  // A slim folded row (All): the reward days that are not shown inline. A tap switches to the Rewards filter.
  const gapRow = (g, i) => (
    <button type="button" key={`gap-${i}`} className="po-rw-gap" onClick={() => setFilter('rw')}>
      <span className="po-rw-gap-ic" aria-hidden="true"><Icon name="sparkle" size={14} /></span>
      <span className="po-rw-gap-tx">{t(g.n === 1 ? 'po_gap_one' : 'po_gap', { n: g.n })} · <b>{fmtEarned(g.nim, lang)} NIM</b></span>
      <span className="chev" aria-hidden="true">›</span>
    </button>
  )

  return (
    <>
      <Header />
      <main className="screen">
        <h2 className="title sv-title">{t('tab_history')}</h2>

        <section className="more-sec hist-cards" ref={cardsRef}>
          <div className="sec-head"><h3>{t('hist_cards')}</h3></div>
          {cards.length === 0 ? (
            <DibSays className="hist-cards-dib" layout="side" size={64} art={<Dib pose="stash" size={64} />}
              text={<>{t('hist_cards_empty').split(/(100\s?%)/).map((p, i) => (/^100/.test(p) ? <b key={i}>{p}</b> : p))}</>} />
          ) : cards.map((g) => (
            <ChunkyCard as="button" type="button" key={g.id} className="hist-card" onClick={() => go('done', { goalId: g.id, mode: 'details' })}>
              <span className="hist-card-logo"><BrandLogo brand={goalBrand(g)} /></span>
              <span className="hist-card-tx"><b>{itemLabel(t, g)}</b><span className="s">{fmtDate(g.payment?.at || g.createdAt, lang)}</span></span>
              <span className="code">{t('home_code')}</span>
            </ChunkyCard>
          ))}
        </section>

        {noHistory ? (
          <section className="hist-empty">
            <span className="hist-empty-ic" aria-hidden="true"><Icon name="tabHistory" size={28} /></span>
            <b>{t('hist_empty_title')}</b>
            <p>{t('hist_empty_body')}</p>
          </section>
        ) : (
          <>
            <div className="po-chips hist-chips" role="group">
              {CHIPS.map(([key, label]) => (
                <ChunkyButton key={key} variant={filter === key ? 'primary' : 'secondary'} className="hist-chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>{t(label)}</ChunkyButton>
              ))}
            </div>
            {sections.length === 0 ? (
              <p className="small po-filter-empty">{t('po_filter_empty')}</p>
            ) : (
              <div className="tl-days">
                {sections.map((s, i) => (s.kind === 'gap' ? gapRow(s, i) : daySection(s)))}
              </div>
            )}
            {filter === 'rw' && rewardDays.length > shownRw && (
              <button type="button" className="po-more" onClick={() => setShownRw((n) => n + RW_MORE)}>{t('po_more')}</button>
            )}
          </>
        )}
      </main>
    </>
  )
}
