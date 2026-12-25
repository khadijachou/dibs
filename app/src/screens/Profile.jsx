import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Header, Icon, Sheet, useFiat } from '../components/ui.jsx'
import { ChunkyCard, ChunkyButton, ProgressTrack } from '../components/chunky.jsx'
import QuestCard from '../components/QuestCard.jsx'
import { AnimalAvatar } from '../components/Avatar.jsx'
import { holidayHatOn } from '../lib/holidayState.js'
import { AvatarSheet } from '../components/AvatarParts.jsx'
import { getAvatar } from '../lib/avatars.js'
import { Medal } from '../components/Badge.jsx'
import { MonthBadge } from '../components/MonthBadge.jsx'
import BadgeSheet from '../components/BadgeSheet.jsx'
import { listGoals } from '../lib/goals.js'
import { markDailyOpen } from '../lib/quests.js'
import { profileStats } from '../lib/profileStats.js'
import { getName } from '../lib/name.js'
import { fmtEarned, fmtNim } from '../lib/format.js'
import { fmtFiatValue } from '../lib/fiatValue.js'
import { BADGES, GROUPS, getBadges, badgeById, badgeCounts, isMonthBadge, monthBadgeKey } from '../lib/badges.js'
import { monthBadgeName } from '../lib/monthly.js'
import { profileTiles } from './profileView.js'
import Stamp from '../components/Stamp.jsx'
import { buildCollection, previewStamps } from '../lib/collection.js'
import { catalogBrands } from '../lib/brands.js'
import { popularPicks, launchSeed } from '../lib/popularPicks.js'
import { RANKS, XP } from '../lib/xp.js'
import { useXp } from '../lib/useXp.js'
import { levelToPlay, markBadges, newBadges, setLevelSeen } from '../lib/seen.js'
import { enabled as friendsEnabled, getFriends, getVis as friendsVis, visSummary, me as loadMe } from '../lib/friends.js'
import { sentGiftCount } from '../lib/gifts.js'
import { useFriends, useWishlist, TurnOnSheet, JoinBoardsSheet } from '../components/FriendsParts.jsx'
import { enabled as boardsEnabled, onAnyBoard as onBoards, cardHidden as boardsCardHidden, hideCard as hideBoardsCard, BOARDS_EVENT } from '../lib/boards.js'
import { useLook, accentClass } from '../components/LookParts.jsx'
import { accentChoice } from '../lib/looks.js'
import { AsFriendPreview } from './FriendProfile.jsx'
import { YearProfileRow } from '../components/YearEntry.jsx'
import { useSwitchGate } from '../components/SwitchPool.jsx'
import { getStaker } from '../lib/nimiq.js'
import { stakeSummary } from '../lib/earned.js'

// Short date for the since line ("Nov 3", "3 nov."), with the year when it is not this year.
const shortDate = (d, lang) => {
  const date = new Date(d)
  const opts = { day: 'numeric', month: 'short', ...(date.getFullYear() !== new Date().getFullYear() ? { year: '2-digit' } : {}) }
  return new Intl.DateTimeFormat(lang, opts).format(date).replace(/ /g, ' ')
}

// The recorded badges (dibs.badges), re-read whenever a badge check records a new one.
function useBadges() {
  const [badges, setBadges] = useState(getBadges)
  useEffect(() => {
    const on = () => setBadges(getBadges())
    window.addEventListener('dibs:badges', on)
    return () => window.removeEventListener('dibs:badges', on)
  }, [])
  return badges
}

// The pool earned figure for the Pool tile, read the same way as the Rewards page (PoolRewards): the switch gate for
// the paused flag, then the staker through stakeSummary with { switching }. Null until it answers (and on a bad read),
// so the tile shows "-" rather than a guess; otherwise it equals the Rewards page total exactly.
function usePoolEarned(address) {
  const gate = useSwitchGate(address)
  const switching = Boolean(gate.paused)
  const [earned, setEarned] = useState(null)
  useEffect(() => {
    if (gate.loading) return undefined
    let live = true
    getStaker(address)
      .then((st) => { if (live) setEarned(stakeSummary(st, address, { switching }).earned) })
      .catch(() => { if (live) setEarned(null) })
    return () => { live = false }
  }, [address, switching, gate.loading])
  return { earned, paused: switching }
}

// Profile (Dibs 2.0, parts 6a + 6b): the identity card (avatar, name, level, XP), the statistics tiles, then the
// Friends / Wishlist / Leaderboards cards. Below those tiles (part 6b): the year row, the empty block, the join-boards
// card, the daily quests, the quest of the week, the badges and the settings, all as chunky cards. Everything here is
// display only (goal ledger, dibs.name, dibs.badges, the chain through stakeSummary). badge/badgeAt: open that badge's
// sheet. section 'quests'/'badges': scroll (badges opens the expanded grid).
export default function Profile({ badge: askedBadge, badgeAt, section, sectionAt }) {
  const { t, lang, address, walletAddress, reset, go } = useApp()
  const name = getName() // changed only in More > Settings
  const fiat = useFiat()
  const badges = useBadges()
  const [expanded, setExpanded] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false) // the friend's-eye preview (View as pill)
  const [sheet, setSheet] = useState(null) // badge id
  useEffect(() => { if (askedBadge && (BADGES.some((b) => b.id === askedBadge) || isMonthBadge(askedBadge))) setSheet(askedBadge) }, [askedBadge, badgeAt])
  useEffect(() => {
    if (section !== 'quests' && section !== 'badges') return undefined
    if (section === 'badges') setExpanded(true)
    const id = requestAnimationFrame(() => document.getElementById(section)?.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(id)
  }, [section, sectionAt])
  // Daily quest: Check your badges, completed when the badge section is opened (expanded, or reached from the quest).
  useEffect(() => { if (expanded) markDailyOpen({ k: 'badges' }, listGoals(address)) }, [expanded, address]) // eslint-disable-line react-hooks/exhaustive-deps

  const goals = listGoals(address)
  const s = profileStats(goals)
  const empty = s.totalSaved === 0 && s.activeGoals === 0 && s.cardsBought === 0
  const earnedState = usePoolEarned(address)

  const earnedList = BADGES.filter((b) => badges[b.id])
  // Spread the word is retired (v2.1.7): sharing earns nothing now, so the badge is no longer earnable. A phone that
  // already holds it keeps it and shows it as before (badgeShown is true); for everyone else it is hidden from the grid
  // and left out of the total, so the collection stays reachable.
  const badgeShown = (b) => b.id !== 'spread' || Boolean(badges.spread)
  // The collection count (base from lib/badges.js) folds in earned month badges; the Monthly group lists only earned
  // months (newest first), never an unearned future one. Drop the retired Spread the word from the total when not held.
  const base = badgeCounts(badges)
  const counts = badges.spread ? base : { ...base, total: base.total - 1 }
  const earnedMonths = Object.keys(badges).filter(isMonthBadge).sort().reverse()
  // The four newest earned badges for the strip, by when they were recorded (dibs.badges[id].at, ms or ISO).
  const atMs = (v) => (typeof v === 'number' ? v : Date.parse(v)) || 0
  const newest = earnedList.slice().sort((a, b) => atMs(badges[b.id]?.at) - atMs(badges[a.id]?.at)).slice(0, 4)
  // New badges pop once (lib/seen.js dibs.seen.badges): 120 ms apart, at most 6 animated, the rest just appear.
  const earnedKey = earnedList.map((b) => b.id).join()
  const [fresh, setFresh] = useState(() => newBadges(earnedList.map((b) => b.id)).slice(0, MAX_POPS))
  useEffect(() => {
    const ids = earnedList.map((b) => b.id)
    const n = newBadges(ids)
    if (!n.length) return
    setFresh((f) => [...f, ...n.filter((id) => !f.includes(id))].slice(0, MAX_POPS))
    markBadges(n)
  }, [earnedKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const popOf = (id) => { const i = fresh.indexOf(id); return i < 0 ? null : i }
  const xp = useXp(address)
  const look = useLook(xp.level) // the user's accent and frame (lib/looks.js), default = unchanged
  const [xpSheet, setXpSheet] = useState(null) // 'ranks' | 'xp'
  // Friends row (hidden when config.friendsUrl is empty). The friend count loads only when Friends is on.
  const friendsState = useFriends()
  const friendsOn = Boolean(friendsState?.on)
  const [turnOnOpen, setTurnOnOpen] = useState(false)
  const [avatarOpen, setAvatarOpen] = useState(false) // the "Your avatar" sheet
  // Leaderboards (v1.7): the card (when Friends is on) and the quiet join card (Friends on, boards on, not joined, not hidden).
  const [, bumpBoards] = useState(0)
  const [joinOpen, setJoinOpen] = useState(false)
  useEffect(() => {
    const on = () => bumpBoards((x) => x + 1)
    window.addEventListener(BOARDS_EVENT, on)
    return () => window.removeEventListener(BOARDS_EVENT, on)
  }, [])
  const showBoards = friendsOn && boardsEnabled()
  const showBoardsCard = showBoards && !onBoards() && !boardsCardHidden() // re-read on the boards event (bumpBoards)
  const [friendCount, setFriendCount] = useState(null)
  useEffect(() => {
    if (!friendsOn || !friendsEnabled()) { setFriendCount(null); return undefined }
    let live = true
    getFriends().then((f) => { if (live) setFriendCount(f.friends?.length ?? 0) }).catch(() => { /* no error on Profile */ })
    return () => { live = false }
  }, [friendsOn])
  // Gift totals (v1.7.6), only when Friends is on. Received: the count in the GET /v1/me gifts array (wishlist and direct);
  // null until it answers and left null on any failure, so a guessed number never shows. Sent: the local gift tags in
  // state 'sent', counted on this phone.
  const [giftsRecv, setGiftsRecv] = useState(null)
  useEffect(() => {
    if (!friendsOn || !friendsEnabled()) { setGiftsRecv(null); return undefined }
    let live = true
    loadMe().then((r) => { if (live) setGiftsRecv(Array.isArray(r?.gifts) ? r.gifts.length : 0) }).catch(() => { /* hidden on failure */ })
    return () => { live = false }
  }, [friendsOn])
  // Wishlist card: count on this phone; "friends see it" only when Friends is on and Wishlist is shared.
  const wished = useWishlist()
  const wlShared = friendsOn && ['friends', 'everyone'].includes(friendsVis().wishlist)
  const wlSub = wished.length === 0
    ? t('frd_wl_empty')
    : `${t(wished.length === 1 ? 'frd_wl_cards_one' : 'frd_wl_cards', { n: wished.length })} · ${t(wlShared ? 'frd_wl_friends' : 'frd_wl_onlyyou')}`
  // "Who sees what" sub line (only shown when Friends is on).
  const whoN = visSummary(friendsVis()).n
  const whoSub = whoN === 0 ? t('frd_vis_none') : t('frd_vis_count', { n: whoN })

  const tiles = profileTiles({
    saved: s.totalSaved, rate: fiat, earned: earnedState.earned, paused: earnedState.paused,
    cards: s.cardsBought, weeks: xp.rhythm.weeks, friendsOn, giftsIn: giftsRecv, giftsOut: sentGiftCount(),
  })
  const friendsSub = friendsOn
    ? (friendCount != null ? t('prof_tile_friends', { n: friendCount }) : t('frd_row_sub'))
    : t('frd_off')

  return (
    <>
      <Header />
      <main className="screen">
        <IdentityCard x={xp} name={name} walletAddress={walletAddress} look={look} accent={accentChoice(xp.level)}
          avatar={getAvatar()} onEditAvatar={() => setAvatarOpen(true)}
          onRanks={() => setXpSheet('ranks')} friendsOn={friendsOn} onViewAs={() => setPreviewOpen(true)}
          since={s.savingSince} savingNow={s.activeGoals} lang={lang} />

        <section className="pstats2">
          <h3 className="sec-head-h">{t('prof_stats_title')}</h3>
          <div className="pstat-grid">
            {tiles.map((tile) => <StatTile key={tile.key} tile={tile} t={t} lang={lang} rate={fiat} />)}
          </div>
        </section>

        <section className="prof-links">
          <div className="prof-links-row">
            {friendsEnabled() && (
              <LinkCard icon="users" tone="mint" name={t('frd_title')} sub={friendsSub}
                onClick={() => (friendsOn ? go('friends') : setTurnOnOpen(true))} />
            )}
            <LinkCard icon="heartFilled" tone="coral" name={t('frd_item_wishlist')} sub={wlSub} onClick={() => go('wishlist')} />
            {showBoards && (
              <LinkCard icon="chart" tone="butter" name={t('board_prof_row')} sub={t('prof_tile_boards')} onClick={() => go('boards')} />
            )}
          </div>
        </section>

        {/* v1.11.1 part 4b: "Your year with Dibs", a chunky row through the recap window (26 Dec to 15 Jan). */}
        <YearProfileRow />

        {empty && (
          <ChunkyCard className="prof-empty2">
            <p>{t('prof_empty')}</p>
            <ChunkyButton onClick={() => reset('home')}>{t('prof_empty_cta')}</ChunkyButton>
          </ChunkyCard>
        )}

        {showBoardsCard && (
          <ChunkyCard className="brd-card2">
            <b>{t('board_card_title')}</b>
            <p>{t('board_card_body')}</p>
            <div className="brd-card-btns">
              <ChunkyButton onClick={() => setJoinOpen(true)}>{t('board_card_join')}</ChunkyButton>
              <ChunkyButton variant="secondary" onClick={() => hideBoardsCard()}>{t('board_card_not')}</ChunkyButton>
            </div>
          </ChunkyCard>
        )}

        <QuestCard id="quests" />

        <section className="badges" id="badges">
          <div className="sec-head">
            <h3>{t('badges_title')}</h3>
            {expanded
              ? <button type="button" className="txt-link" onClick={() => setExpanded(false)}>{t('badges_less')}</button>
              : <span className="small">{t('badges_count', { n: counts.earned, total: counts.total })}</span>}
          </div>
          {!expanded && (newest.length
            ? <div className="bstrip">{newest.map((b) => <BadgeCell key={b.id} id={b.id} earned big pop={popOf(b.id)} onOpen={setSheet} />)}</div>
            : <p className="small">{t('badges_none')}</p>)}
          {expanded && GROUPS.map((g) => (g === 'monthly'
            ? (earnedMonths.length > 0 && (
              <div className="bgroup" key={g}>
                <h4>{t('badge_group_monthly')}</h4>
                <div className="bgrid">{earnedMonths.map((id) => <MonthCell key={id} id={id} onOpen={setSheet} />)}</div>
              </div>
            ))
            : (
              <div className="bgroup" key={g}>
                <h4>{t(`badge_g_${g}`)}</h4>
                <div className="bgrid">{BADGES.filter((b) => b.group === g && badgeShown(b)).map((b) => <BadgeCell key={b.id} id={b.id} earned={Boolean(badges[b.id])} pop={popOf(b.id)} onOpen={setSheet} />)}</div>
              </div>
            )))}
          {!expanded && <ChunkyButton variant="secondary" className="bsee2" onClick={() => setExpanded(true)}>{t('badges_all', { total: counts.total })} ›</ChunkyButton>}
        </section>

        {/* Collection (2.0.2): a stamp for every brand you get a card from. The whole card opens the collection page. */}
        <CollectionCard />

        <section className="prof-settings2">
          <ChunkyCard className="set2">
            <button type="button" className="set2-row" onClick={() => go('myLook')}>
              <span className="pstat2-ic butter" aria-hidden="true"><Icon name="sparkle" size={20} stroke={2.3} /></span>
              <span className="set2-mid"><b>{t('look_title')}</b><small>{t('look_row_sub')}</small></span>
              <span className="set2-chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
            </button>
            <button type="button" className="set2-row" onClick={() => setXpSheet('xp')}>
              <span className="pstat2-ic coral" aria-hidden="true"><Icon name="bulb" size={20} stroke={2.3} /></span>
              <span className="set2-mid"><b>{t('xp_how')}</b><small>{t('prof_xp_row_sub')}</small></span>
              <span className="set2-chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
            </button>
            {friendsOn && (
              <button type="button" className="set2-row" onClick={() => go('friendProfile', { me: true })}>
                <span className="pstat2-ic mint" aria-hidden="true"><Icon name="eye" size={20} stroke={2.3} /></span>
                <span className="set2-mid"><b>{t('frd_who')}</b><small>{whoSub}</small></span>
                <span className="set2-chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
              </button>
            )}
          </ChunkyCard>
        </section>
      </main>
      {xpSheet === 'ranks' && <RanksSheet x={xp} onHow={() => setXpSheet('xp')} onClose={() => setXpSheet(null)} />}
      {xpSheet === 'xp' && <XpSheet x={xp} onClose={() => setXpSheet(null)} />}
      {sheet && <BadgeSheet id={sheet} badges={badges} goals={goals} onClose={() => setSheet(null)} />}
      {previewOpen && <AsFriendPreview onClose={() => setPreviewOpen(false)} />}
      {turnOnOpen && <TurnOnSheet onClose={() => setTurnOnOpen(false)} />}
      {avatarOpen && <AvatarSheet address={walletAddress} onClose={() => setAvatarOpen(false)} />}
      {joinOpen && <JoinBoardsSheet onClose={() => setJoinOpen(false)} />}
    </>
  )
}

// The Collection card (2.0.2): "Your collection", a row of five small stamps (got first, then saving, then not yet
// from Popular), a mint progress track, one line, and the button to the collection page. Display only (the goal ledger,
// the recorded badges, the live catalogue). With nothing got and no goal the stamps fade and the line invites a start.
function CollectionCard() {
  const { t, address, go } = useApp()
  const catalog = catalogBrands()
  const data = buildCollection({ goals: listGoals(address), catalog, badges: getBadges() })
  const popularKeys = popularPicks(catalog, [], launchSeed()).map((b) => b.key)
  const row = previewStamps(data.stamps, 5, popularKeys)
  const pct = data.total > 0 ? Math.round((data.got / data.total) * 100) : 0
  const saving = data.stamps.find((s) => s.state === 'saving')
  const savingName = saving ? (saving.brand?.name || saving.key || '').replace(/ gift card$/i, '') : ''
  const empty = data.got === 0 && !saving
  const line = empty
    ? `${t('coll_line')} ${t('coll_line_empty')}`
    : `${t('coll_line')}${saving ? ` ${t('coll_line_saving', { brand: savingName })}` : ''}`
  return (
    <section className="prof-coll">
      <ChunkyCard className="coll-card">
        <div className="coll-card-head">
          <b className="coll-card-title">{t('coll_title')}</b>
          <span className="coll-card-count">{t('coll_count', { got: data.got, total: data.total })}</span>
        </div>
        <div className={`coll-card-row${empty ? ' faded' : ''}`}>
          {row.map((s) => <Stamp key={s.key} stamp={s} size={48} />)}
        </div>
        <ProgressTrack className="coll-card-track" percent={pct} color="#15896A" />
        <p className="coll-card-line">{line}</p>
        <ChunkyButton variant="secondary" className="coll-card-see" onClick={() => go('collection')}>{t('coll_see')} ›</ChunkyButton>
      </ChunkyCard>
    </section>
  )
}

const MAX_POPS = 6
// The solid drop-shadow colour under a badge in the newest-earned strip: the badge group's edge, falling back to coral.
const BADGE_EDGE = { way: '#B02A10', set: '#C99A1E', grow: '#0E6A51', quest: '#C99A1E', special: '#B4890E' }
// pop: its place among the new badges (pops 120 ms after the one before), or null. big: the 64 px strip cell (a solid
// bottom shadow under the medal, the name in Poppins); plain = the 58 px cell of the expanded grid.
function BadgeCell({ id, earned, pop = null, onOpen, big = false }) {
  const { t } = useApp()
  const style = {}
  if (pop != null) style['--d'] = `${pop * 120}ms`
  if (big && earned) style['--be'] = BADGE_EDGE[badgeById(id)?.group] || '#B02A10'
  return (
    <button type="button" className={`bcell${earned ? '' : ' locked'}${big ? ' big' : ''}${pop != null ? ' bnew' : ''}`} style={Object.keys(style).length ? style : undefined} onClick={() => onOpen(id)}>
      <Medal id={id} earned={earned} size={big ? 64 : 58} />
      <span>{t(`badge_${id}`)}</span>
    </button>
  )
}

// A month-challenge badge cell (Dibs 2.0 part 7a): the butter MonthBadge art and its "December 2026" name. Always earned
// (the Monthly group only lists earned months). Taps open its sheet.
function MonthCell({ id, onOpen }) {
  const { t, lang } = useApp()
  return (
    <button type="button" className="bcell" onClick={() => onOpen(id)}>
      <MonthBadge monthKey={monthBadgeKey(id)} size={58} earned />
      <span>{monthBadgeName(monthBadgeKey(id), t, lang)}</span>
    </button>
  )
}

// One statistics tile (Dibs 2.0 part 6a): a chunky card with a coloured 38 px icon tile on the left, the value and its
// label on the right. The value and label come from profileTiles; the formatting (with the language) is here.
function StatTile({ tile, t, lang, rate }) {
  let value
  if (tile.kind === 'earned') {
    // fmtEarned already carries the sign: "+418" for a positive, "0" for zero (no "+"); null shows "-".
    value = tile.value == null
      ? <b>-</b>
      : <b className="pstat2-mint">{fmtEarned(tile.value, lang)}<small> NIM</small></b>
  } else if (tile.kind === 'nim') {
    value = <b>{fmtNim(tile.value, lang)}<small> NIM</small></b>
  } else {
    value = <b>{fmtNim(tile.value, lang)}</b>
  }
  // The Saved label carries the fiat value when there is a live rate ("Saved · $14.57"); otherwise just the label.
  const label = tile.key === 'saved' && tile.fiat && rate
    ? `${t('prof_saved')} · ${fmtFiatValue(tile.value, rate, lang)}`
    : t(tile.labelKey)
  return (
    <ChunkyCard className="pstat2">
      <span className={`pstat2-ic ${tile.tone}`} aria-hidden="true"><Icon name={tile.icon} size={20} stroke={2.3} /></span>
      <span className="pstat2-tx">
        <span className="pstat2-val">{value}</span>
        <span className="pstat2-lab">{label}</span>
      </span>
    </ChunkyCard>
  )
}

// A Friends / Wishlist / Leaderboards card (Dibs 2.0 part 6a): a chunky card, a coloured 38 px icon tile, the name and a
// muted sub. The whole card is the tap, with the same destination as the old row.
function LinkCard({ icon, tone, name, sub, onClick }) {
  return (
    <ChunkyCard as="button" type="button" className="prof-link" onClick={onClick}>
      <span className={`pstat2-ic ${tone}`} aria-hidden="true"><Icon name={icon} size={20} stroke={2.3} /></span>
      <span className="prof-link-tx">
        <b className="prof-link-name">{name}</b>
        <small className="prof-link-sub">{sub}</small>
      </span>
      <span className="prof-link-chev" aria-hidden="true">›</span>
    </ChunkyCard>
  )
}

// Level up on the identity card, once per level (lib/seen.js dibs.seen.level): the bar fills to 100 % (400 ms), the level
// number flips to the new one, the bar empties and fills to the new progress (500 ms), the XP text counting along. A level
// reached while Profile was closed plays the next time it opens. Reduced motion: the final state at once. Returns the view
// to draw, or null for the live figures.
const needOf = (level) => 100 + 50 * (level - 1)
const reducedMotion = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }
function levelPlan(x) {
  const p = levelToPlay(x.level, x.into)
  if (!p) return null
  if (reducedMotion()) { setLevelSeen(x.level, x.into); return null }
  return { from: p.from, fromInto: Math.min(p.into, needOf(p.from)), to: x.level }
}
// The card as it was before the level up: the old level and its XP.
const startView = (plan) => ({ level: plan.from, need: needOf(plan.from), into: plan.fromInto, pct: Math.round((plan.fromInto / needOf(plan.from)) * 100), barMs: 0, flip: false })
function useLevelUp(x) {
  const [plan, setPlan] = useState(() => levelPlan(x))
  const [view, setView] = useState(null)
  const xRef = useRef(x)
  xRef.current = x
  // No level up to play: keep the stored figures current. A level reached while Profile is open plays at once.
  useEffect(() => {
    if (plan) return
    const p = levelPlan(x)
    if (p) setPlan(p)
    else setLevelSeen(x.level, x.into)
  }, [x.level, x.into, plan]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!plan) { setView(null); return undefined }
    const oldNeed = needOf(plan.from)
    const timers = []
    const raf = { id: 0 }
    const at = (ms, fn) => timers.push(setTimeout(fn, ms))
    const count = (from, to, ms) => {
      const start = performance.now()
      const tick = (now) => {
        const k = Math.min(1, (now - start) / ms)
        const e = 1 - Math.pow(1 - k, 3)
        setView((v) => v && { ...v, into: from + (to - from) * e })
        if (k < 1) raf.id = requestAnimationFrame(tick)
      }
      cancelAnimationFrame(raf.id)
      raf.id = requestAnimationFrame(tick)
    }
    setView(startView(plan))
    at(350, () => { setView((v) => ({ ...v, pct: 100, barMs: 400 })); count(plan.fromInto, oldNeed, 400) })
    at(750, () => setView((v) => ({ ...v, flip: true })))
    at(950, () => setView((v) => ({ ...v, level: plan.to })))
    at(1150, () => {
      const live = xRef.current
      setView((v) => ({ ...v, flip: false, pct: 0, barMs: 0, into: 0, need: live.need }))
    })
    at(1190, () => {
      const live = xRef.current
      setView((v) => ({ ...v, pct: live.need ? Math.min(100, Math.round((live.into / live.need) * 100)) : 0, barMs: 500 }))
      count(0, live.into, 500)
    })
    at(1750, () => { const live = xRef.current; setLevelSeen(Math.max(plan.to, live.level), live.into); setPlan(null) })
    return () => { timers.forEach(clearTimeout); cancelAnimationFrame(raf.id) }
  }, [plan])
  return plan ? view || startView(plan) : null
}

// Identity card (Dibs 2.0 part 6a): a chunky card with a soft top band (three decorative dots), the avatar in its rank
// frame overlapping the band, the name in its accent, a rank chip that opens the Ranks sheet, the "saving since" line,
// and the XP bar. The View as pill (Friends on) sits top right of the band. It keeps the level-up animation (useLevelUp).
function IdentityCard({ x, name, walletAddress, look, accent, avatar, onEditAvatar, onRanks, friendsOn, onViewAs, since, savingNow, lang }) {
  const { t } = useApp()
  const v = useLevelUp(x)
  const level = v ? v.level : x.level
  const into = v ? Math.round(v.into) : x.into
  const need = v ? v.need : x.need
  const pct = v ? v.pct : x.need ? Math.min(100, Math.round((x.into / x.need) * 100)) : 0
  const sinceLine = since
    ? `${t('prof_since_line', { date: shortDate(since, lang) })}${savingNow > 0 ? ` · ${t('prof_saving_now', { n: savingNow })}` : ''}`
    : null
  return (
    <ChunkyCard className="prof-id2">
      <div className="prof-id2-band" aria-hidden="true" />
      {friendsOn && (
        <button type="button" className="prof-id2-viewas" onClick={onViewAs}>
          <Icon name="eye" size={13} />{t('prof_view_as')}
        </button>
      )}
      <div className="prof-id2-body">
        <button type="button" className="prof-id2-avbtn" onClick={onEditAvatar} aria-label={t('look_avatar_title')}>
          <AnimalAvatar choice={avatar} address={walletAddress} size={92} className="prof-id2-av" frame={look.frame} hat={holidayHatOn()}
            fallback={name ? <span className="prof-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span> : null} />
          <span className="prof-id2-pencil" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 5.5l4 4M4 20l1-4L16 5a2 2 0 0 1 3 3L8 19z" /></svg>
          </span>
        </button>
        {name && <div className={`prof-id2-name ${accentClass(accent)}`}>{name}</div>}
        <button type="button" className="prof-id2-rank" onClick={onRanks}>
          <span>{t('level_n', { n: level })} · {t(`rank_${x.rank.id}`)}</span>
          <Icon name="chevron" size={14} />
        </button>
        {sinceLine && <div className="prof-id2-since">{sinceLine}</div>}
        <ProgressTrack className="prof-xp-track" percent={pct} color="#FFC94D" label={t('xp_of', { into, need })}
          fillStyle={v ? { transition: v.barMs ? `width ${v.barMs}ms ease-out` : 'none' } : undefined} />
      </div>
    </ChunkyCard>
  )
}

// The ranks as a horizontal path of 6 nodes (Dibs 2.0 part 22): each node the rank's level, reached ranks mint, the
// rank name under it, then the muted "Levels have no end." tail. The tail reuses ranks_line (the only place those words
// live): render it with a sentinel in the {list} slot and keep the sentence after it, so no new string is added and it
// stays correct in en, fr and es. Shared by the XP sheet and the Ranks sheet (same RANKS data).
const rankTail = (t) => t('ranks_line', { list: '§' }).split('§. ').pop()
function RankPath({ x, t }) {
  return (
    <div className="rankpath-wrap">
      <h4 className="rankpath-h">{t('ranks_title')}</h4>
      <ol className="rankpath">
        {RANKS.map((r) => (
          <li key={r.id} className={`rankpath-node${x.level >= r.level ? ' on' : ''}`}>
            <span className="rankpath-dot">{r.level}</span>
            <span className="rankpath-name">{t(`rank_${r.id}`)}</span>
          </li>
        ))}
      </ol>
      <p className="ranks-p rankpath-end">{rankTail(t)}</p>
    </div>
  )
}

function RanksSheet({ x, onHow, onClose }) {
  const { t } = useApp()
  return (
    <Sheet title={t('ranks_title')} onClose={onClose}>
      <RankPath x={x} t={t} />
      <h4 className="ranks-h">{t('rhythm_title')}</h4>
      <p className="ranks-p">{t('rhythm_body')}</p>
      <p className="ranks-now">{x.rhythm.level > 0 ? t('rhythm_now', { weeks: x.rhythm.weeks, pct: x.rhythm.level * 10 }) : t('rhythm_none')}</p>
      <button type="button" className="btn ghost" onClick={onHow}>{t('xp_how')}</button>
      <button type="button" className="btn ghost" onClick={onClose}>{t('ob_close')}</button>
    </Sheet>
  )
}

// The ways to earn XP: label, amount, optional note. The tone of each row's tile cycles coral / mint / butter.
const XP_ROWS = [['xp_r_open', XP.open], ['xp_r_daily', XP.daily], ['xp_r_dayfull', XP.daily], ['xp_r_add', XP.deposit, 'xp_r_add_note'],
  ['xp_r_1000', XP.thousand], ['xp_r_milestone', XP.milestone], ['xp_r_quest', XP.quest], ['xp_r_badge', XP.badge], ['xp_r_card', XP.card]]
const XP_TONES = ['coral', 'mint', 'butter']

function XpSheet({ x, onClose }) {
  const { t } = useApp()
  return (
    <Sheet title={t('xp_how')} onClose={onClose}>
      <p className="ranks-p">{t('xp_sheet_lead', { n: x.level, rank: t(`rank_${x.rank.id}`) })}</p>
      <ul className="xp2-list">
        {XP_ROWS.map(([key, n, note], i) => (
          <li className="xp2-row" key={key}>
            <span className={`v2tile t32 ${XP_TONES[i % 3]}`} aria-hidden="true" />
            <span className="xp2-tx"><b>{t(key)}</b>{note && <small>{t(note)}</small>}</span>
            <span className="xp2-pill">{t('xp_pill', { n })}</span>
          </li>
        ))}
      </ul>
      <RankPath x={x} t={t} />
      <button type="button" className="btn ghost" onClick={onClose}>{t('ob_close')}</button>
    </Sheet>
  )
}
