// Leaderboards (v1.7): two tabs. Friends ranks by Profile XP; Global ranks by level (v1.7.12). Reached from Profile.
// Opt-in: a phone that has not joined sees a quiet join prompt here. Any server failure shows the one Friends notice,
// never a toast elsewhere. No arrows, no "you're behind", no countdown.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Header, Icon } from '../components/ui.jsx'
import { ChunkyCard, ChunkyButton } from '../components/chunky.jsx'
import { Avatar, AnimalAvatar } from '../components/Avatar.jsx'
import { accentClass } from '../components/LookParts.jsx'
import { Skeleton, FriendNotice, JoinBoardsSheet } from '../components/FriendsParts.jsx'
import { rankOf } from '../lib/xp.js'
import { getAvatar } from '../lib/avatars.js'
import {
  getBoardsState, onAnyBoard, friendsBoard, globalBoard, globalRows, setBoards, refreshBoards, BOARDS_EVENT, rowAvatar,
} from '../lib/boards.js'
import { getState as friendsState } from '../lib/friends.js'

const fmtN = (n, lang) => { try { return Number(n || 0).toLocaleString(lang) } catch { return String(n || 0) } }

// Live board membership ({ friends, global }), re-read on the boards event (join, leave).
function useBoardsState() {
  const [s, setS] = useState(() => getBoardsState())
  useEffect(() => {
    const on = () => setS(getBoardsState())
    window.addEventListener(BOARDS_EVENT, on)
    return () => window.removeEventListener(BOARDS_EVENT, on)
  }, [])
  return s
}

// One row: place, avatar (the person's picked animal in their rank frame on Friends, else the Dibs default identicon from
// the id), name (its accent on Friends), and the level line. Friends also shows the XP column; Global shows no XP and
// reads "Level hidden" when the member shares no level. The avatar follows each person's own "Your avatar" visibility
// (decided on the server); the viewer's own row always shows their own avatar, drawn from the local choice (rowAvatar).
function Row({ r, isMe, tab }) {
  const { t, lang, walletAddress } = useApp()
  const isFriends = tab === 'friends'
  const levelLine = r.level != null
    ? t('frd_level_rank', { n: r.level, rank: t(`rank_${rankOf(r.level).id}`) })
    : (isFriends ? null : t('board_level_hidden'))
  const place = r.place ?? null
  const medal = place >= 1 && place <= 3 ? ` m${place}` : ' mn'
  const frame = isFriends ? r.look?.frame : null
  const av = rowAvatar(r, { isMe, myAvatar: getAvatar() })
  return (
    <ChunkyCard className={`brd-row2${isMe ? ' me' : ''}`}>
      <span className={`brd-medal${medal}`}>{place ?? ''}</span>
      {av.seed
        ? <Avatar seed={r.id} size={40} className="frd-av brd-av" frame={frame} />
        : <AnimalAvatar choice={av.animal || getAvatar()} address={walletAddress} size={40} className="frd-av brd-av" frame={frame} />}
      <span className="frd-row-mid">
        <b className={isFriends ? accentClass(r.look?.accent) : undefined}>{r.name}{isMe && <span className="brd-you"> {t('board_you')}</span>}</b>
        {levelLine && <small>{levelLine}</small>}
      </span>
      {isFriends && <span className="brd-val">{t('board_xp', { xp: fmtN(r.xp, lang) })}</span>}
    </ChunkyCard>
  )
}

export default function Boards({ tab: initialTab }) {
  const { t, lang, go, back } = useApp()
  const st = useBoardsState()
  const joined = onAnyBoard()
  const [tab, setTab] = useState(initialTab === 'global' ? 'global' : 'friends')
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)
  const [loading, setLoading] = useState(true)
  const [joinOpen, setJoinOpen] = useState(false)
  const listRef = useRef(null)

  useEffect(() => { refreshBoards() }, [])

  const load = useCallback((which) => {
    setLoading(true); setErr(false); setData(null)
    const call = which === 'global' ? globalBoard : friendsBoard
    return call().then((d) => { setData(d); setLoading(false) }).catch(() => { setErr(true); setLoading(false) })
  }, [])
  useEffect(() => { if (joined) load(tab) }, [tab, joined, load])

  // Global can be a long list: once it is in, bring my own row into view if it sits below the fold. Smooth, or instant
  // when the viewer asks for reduced motion. Friends is short and already fits, so it is left alone.
  useEffect(() => {
    if (tab !== 'global' || loading || err || !data) return
    const el = listRef.current?.querySelector('.brd-row2.me')
    if (!el) return
    if (el.getBoundingClientRect().top <= window.innerHeight) return // already on screen
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
  }, [tab, loading, err, data])

  // Not joined: a quiet join prompt (the row still brings people here).
  if (!joined) {
    return (
      <>
        <Header onBack={back} />
        <main className="screen">
          <h2 className="title">{t('board_title')}</h2>
          <section className="card brd-join-card">
            <b>{t('board_card_title')}</b>
            <p className="small">{t('board_card_body')}</p>
            <button type="button" className="btn" onClick={() => setJoinOpen(true)}>{t('board_card_join')}</button>
          </section>
        </main>
        {joinOpen && <JoinBoardsSheet onClose={() => setJoinOpen(false)} />}
      </>
    )
  }

  const myId = friendsState()?.id || null
  const needFriends = tab === 'friends' && data && data.needFriends
  const count = data?.count
  // Global lists every member (globalRows); Friends keeps its own ranked rows.
  const rows = tab === 'friends' ? (data?.rows || []) : globalRows(data)
  const hidden = tab === 'friends' ? (data?.hidden || 0) : 0 // friends who joined but hide their level (Friends tab only)
  // Meta line: Friends = all-time Profile XP (or "just you" when no friend is shown); Global = all-time, by level.
  const meta = tab === 'global'
    ? t('board_meta_global_level', { n: fmtN(count || 0, lang) })
    : (count > 0 ? t('board_meta_friends', { n: fmtN(count, lang) }) : t('board_meta_friends_alone'))

  const leave = async (which, on) => {
    const next = { friends: st?.friends || false, global: st?.global || false, [which]: on }
    try { await setBoards(next); if (!next.friends && !next.global) back() } catch { /* quiet */ }
  }

  return (
    <>
      <Header onBack={back} />
      <main className="screen">
        <h2 className="title">{t('board_title')}</h2>
        <div className="brd-tabs2" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'friends'} className={`brd-tab${tab === 'friends' ? ' on' : ''}`} onClick={() => setTab('friends')}><Icon name="users" size={18} stroke={2.2} />{t('board_tab_friends')}</button>
          <button type="button" role="tab" aria-selected={tab === 'global'} className={`brd-tab${tab === 'global' ? ' on' : ''}`} onClick={() => setTab('global')}><Icon name="chart" size={18} stroke={2.2} />{t('board_tab_global')}</button>
        </div>

        {!needFriends && !loading && <p className="brd-meta">{meta}</p>}

        {loading && <Skeleton rows={4} />}
        {err && <FriendNotice onRetry={() => load(tab)} />}

        {!loading && !err && needFriends && (
          <ChunkyCard className="brd-need2">
            <b>{t('board_need_title')}</b>
            <p className="small">{data.friends === 1 ? t('board_need_sub_one') : data.friends === 0 ? t('board_need_sub_zero') : t('board_need_sub', { n: data.friends })}</p>
            <div className="frd-invite-btns">
              <ChunkyButton onClick={() => go('friends')}>{t('board_invite')}</ChunkyButton>
              <ChunkyButton variant="secondary" onClick={() => setTab('global')}>{t('board_see_global')}</ChunkyButton>
            </div>
          </ChunkyCard>
        )}

        {!loading && !err && !needFriends && (
          <>
            <section className="brd-list2" ref={listRef}>
              {rows.map((r) => <Row key={r.id} r={r} isMe={r.id === myId} tab={tab} />)}
            </section>
            {hidden > 0 && (
              <ChunkyCard className="brd-note2">
                <p>{hidden === 1 ? t('board_hidden_level_one') : t('board_hidden_level', { n: fmtN(hidden, lang) })}</p>
              </ChunkyCard>
            )}
          </>
        )}

        <section className="brd-boards2">
          <h3 className="brd-boards-h">{t('board_yours')}</h3>
          <ChunkyCard className="brd-sw-card">
            <div className="brd-sw-row2">
              <span className="v2tile t36 mint" aria-hidden="true"><Icon name="users" size={20} stroke={2.2} /></span>
              <span className="frd-row-mid"><b>{t('board_sw_friends')}</b><small>{t('board_sw_friends_sub')}</small></span>
              <button type="button" role="switch" aria-checked={Boolean(st?.friends)} aria-label={t('board_sw_friends')} className={`switch${st?.friends ? ' on' : ''}`} onClick={() => leave('friends', !st?.friends)}><i /></button>
            </div>
            <div className="brd-sw-row2">
              <span className="v2tile t36 butter" aria-hidden="true"><Icon name="chart" size={20} stroke={2.2} /></span>
              <span className="frd-row-mid"><b>{t('board_sw_global')}</b><small>{t('board_sw_global_sub')}</small></span>
              <button type="button" role="switch" aria-checked={Boolean(st?.global)} aria-label={t('board_sw_global')} className={`switch${st?.global ? ' on' : ''}`} onClick={() => leave('global', !st?.global)}><i /></button>
            </div>
          </ChunkyCard>
        </section>
      </main>
    </>
  )
}
