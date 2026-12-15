// Friends: the invite card (code + share), invites to accept, and the friends list. Reached from Profile when
// Friends is on. Any server failure shows the notice here only (never a toast or banner on other screens).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useApp } from '../App.jsx'
import { Header, Icon } from '../components/ui.jsx'
import { ChunkyCard, ChunkyButton } from '../components/chunky.jsx'
import { FriendAvatar } from '../components/Avatar.jsx'
import { accentClass } from '../components/LookParts.jsx'
import {
  useFriends, Skeleton, FriendNotice, AddByCodeSheet, shareInvite, copyCode, brandByKey,
} from '../components/FriendsParts.jsx'
import { loadFriends, acceptInvite, declineInvite, getPendingCode, setPendingCode, getVis, visSummary } from '../lib/friends.js'
import { giftGoalIds, giftOf } from '../lib/gifts.js'

// The thanks a friend has sent me, from my own gift tags on this phone (lib/gifts.js): for each friend id, the brand
// keys of gifts I sent that they thanked. The tags' `thanked` flag is set when I open the friend's profile, so this
// needs no extra server read (the Friends list has no thanks of its own). Duplicates are dropped.
function thanksByFriend() {
  const map = {}
  for (const id of giftGoalIds()) {
    const tag = giftOf(id)
    if (tag && tag.state === 'sent' && tag.thanked && tag.friendId && tag.brandKey) {
      const set = (map[tag.friendId] ||= new Set())
      set.add(tag.brandKey)
    }
  }
  return map
}

export default function Friends({ addCode }) {
  const { t, go, back, toast } = useApp()
  const st = useFriends()
  // "Who sees what" sub line, re-read on every render (useFriends re-renders on a visibility change).
  const whoN = visSummary(getVis()).n
  const whoSub = whoN === 0 ? t('frd_vis_none') : t('frd_vis_count', { n: whoN })
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)
  const [loading, setLoading] = useState(true)
  const [prefill] = useState(() => addCode || getPendingCode() || '') // a ?friend code kept from before turn-on
  const [addOpen, setAddOpen] = useState(Boolean(prefill))
  useEffect(() => { if (prefill) setPendingCode(null) }, [prefill]) // consume it once
  const [acting, setActing] = useState(null) // invite id being accepted/declined
  const thanks4friend = useMemo(() => thanksByFriend(), [data]) // the thanks lines, from local gift tags

  const load = useCallback(() => {
    setErr(false)
    return loadFriends().then((d) => { setData(d); setLoading(false) }).catch(() => { setErr(true); setLoading(false) })
  }, [])
  useEffect(() => { load() }, [load])

  // Friends off (deleted elsewhere, or a 401): leave for Profile.
  useEffect(() => { if (st && !st.on) back() }, [st]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!st) return <><Header onBack={back} /><main className="screen" /></>

  const act = async (fn, id) => { setActing(id); try { await fn(id); await load() } finally { setActing(null) } }
  const invites = data?.invites || []
  const friends = data?.friends || []
  const empty = !loading && !err && !invites.length && !friends.length

  return (
    <>
      <Header onBack={back} />
      <main className="screen">
        <h2 className="title">{t('frd_title')}</h2>

        <ChunkyCard className="frd-invite2">
          <div className="frd-invite2-head">
            <span className="v2tile t36 coral" aria-hidden="true"><Icon name="users" size={20} stroke={2.2} /></span>
            <span className="frd-invite2-tx"><b>{t('frd_invite_cta')}</b><small>{t('frd_invite_sub')}</small></span>
          </div>
          <button type="button" className="frd-codebox2" onClick={() => copyCode(t, st.code, toast)}>
            <b>{st.code}</b><small>{t('frd_your_code')}</small>
          </button>
          <div className="frd-invite-btns">
            <ChunkyButton className="frd-share-btn" onClick={() => shareInvite(t, st.code, toast)}><Icon name="share" size={18} />{t('frd_share_link')}</ChunkyButton>
            <ChunkyButton variant="secondary" className="frd-add-btn" onClick={() => setAddOpen(true)}>{t('frd_add_by_code')}</ChunkyButton>
          </div>
        </ChunkyCard>

        <ChunkyCard as="button" type="button" className="frd-who2" onClick={() => go('friendProfile', { me: true })}>
          <span className="v2tile t36 mint" aria-hidden="true"><Icon name="eye" size={20} stroke={2.2} /></span>
          <span className="frd-row-mid"><b>{t('frd_who')}</b><small>{whoSub}</small></span>
          <span className="chev" aria-hidden="true">›</span>
        </ChunkyCard>

        {loading && <Skeleton rows={3} />}
        {err && <FriendNotice onRetry={() => { setLoading(true); load() }} />}

        {!loading && !err && (
          <>
            {invites.length > 0 && (
              <section className="frd-sec2">
                <div className="frd2-sec-head"><h3>{t('frd_invites')}</h3><span className="frd2-count">{invites.length}</span></div>
                {invites.map((inv) => (
                  <ChunkyCard className="frd-inv2" key={inv.id}>
                    <FriendAvatar avatar={inv.from.avatar} name={inv.from.name} size={42} className="frd-frow-av" />
                    <span className="frd-row-mid"><b>{inv.from.name}</b><small>{t('frd_wants')}</small></span>
                    <span className="frd-inv-acts">
                      <ChunkyButton size={40} className="frd-accept2" disabled={acting === inv.id} onClick={() => act(acceptInvite, inv.id)}>{t('frd_accept')}</ChunkyButton>
                      <button type="button" className="frd-x2" aria-label={t('frd_decline')} disabled={acting === inv.id} onClick={() => act(declineInvite, inv.id)}><Icon name="close" size={18} stroke={2} /></button>
                    </span>
                  </ChunkyCard>
                ))}
              </section>
            )}

            {friends.length > 0 && (
              <section className="frd-sec2">
                <div className="frd2-sec-head"><h3>{t('frd_title')}</h3><span className="frd2-count">{friends.length}</span></div>
                <ChunkyCard className="frd-flist">
                  {friends.map((f) => {
                    const sub = f.level != null ? t('frd_level_rank', { n: f.level, rank: t(`rank_${f.rank}`) }) : f.sharesNothing ? t('frd_shares_nothing') : null
                    const thanks = [...(thanks4friend[f.id] || [])]
                    return (
                      <div key={f.id} className="frd-fitem">
                        <button type="button" className="frd-frow" onClick={() => go('friendProfile', { id: f.id, since: f.since })}>
                          <FriendAvatar avatar={f.avatar} name={f.name} size={42} className="frd-frow-av" frame={f.look?.frame} />
                          <span className="frd-row-mid"><b className={accentClass(f.look?.accent)}>{f.name}</b>{sub && <small>{sub}</small>}</span>
                          <span className="chev" aria-hidden="true">›</span>
                        </button>
                        {thanks.map((bk) => {
                          const b = brandByKey(bk)
                          return <p key={bk} className="frd-thanks-line">{t('frd_thanks_line', { name: f.name, brand: b?.name || bk })}</p>
                        })}
                      </div>
                    )
                  })}
                </ChunkyCard>
              </section>
            )}

            {empty && (
              <ChunkyCard className="frd-empty2">
                <span className="v2tile t36 coral frd-empty2-ic" aria-hidden="true"><Icon name="users" size={24} stroke={2.2} /></span>
                <b>{t('frd_empty_title')}</b>
                <p className="small">{t('frd_empty_sub')}</p>
                <div className="frd-invite-btns">
                  <ChunkyButton className="frd-share-btn" onClick={() => shareInvite(t, st.code, toast)}><Icon name="share" size={18} />{t('frd_invite_cta')}</ChunkyButton>
                  <ChunkyButton variant="secondary" className="frd-add-btn" onClick={() => setAddOpen(true)}>{t('frd_add_by_code')}</ChunkyButton>
                </div>
              </ChunkyCard>
            )}
          </>
        )}
      </main>
      {addOpen && <AddByCodeSheet prefill={prefill} onClose={() => setAddOpen(false)} onSent={() => { setAddOpen(false); load() }} />}
    </>
  )
}
