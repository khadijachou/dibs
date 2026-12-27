import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { Icon, Notice } from './ui.jsx'
import { getGoal, savedNim, updateGoal } from '../lib/goals.js'
import { goalCardIssue, payLockedFor, readyReturnPatch } from '../lib/availability.js'
import { useCatalogReady } from '../lib/useCatalog.js'
import { autoWatchGoal, isWatched, productKey, watchAdd, watchRemove } from '../lib/watch.js'
import { fmtNim } from '../lib/format.js'

// "This card isn't available right now." on the goal card, the goal screen and at checkout, with two ways out:
//   Change card     → catalogue in change mode (Catalog changeFor → Plan), no transaction, NIM and history kept
//   Get my NIM back → the existing withdraw flow (Unlock mode 'withdraw'); a goal already unlocked (ready) has its NIM
//                     in the wallet, so it is only recorded as returned, exactly as the end of a withdraw does.
// When the card is out of stock (not withdrawn), the notice becomes "{brand} is sold out for now": the goal is watched
// without asking (lib/watch.js, phone only), and a mint line offers Stop / Notify me. 'gone' keeps today's notice.
// Never blocks or changes the saved NIM. force: show even when the catalogue check says ok (the shop refused at checkout).
export function CardIssue({ goal, force = false }) {
  const { t, lang, address, go, reset, toast } = useApp()
  useCatalogReady() // availability is judged only from the server catalogue; re-check when it lands (2.1.3)
  const out = goalCardIssue(goal) === 'out'
  const product = goal?.brandKey ? productKey(goal.brandKey, goal.region) : null
  const label = goal ? `${goal.brandName || ''}${goal.region ? ` (${t(`region_${goal.region}`)})` : ''}` : ''
  // Watch the sold-out product without asking, once per goal (a later Stop is respected on remount, lib/watch.js).
  useEffect(() => { if (out && product) autoWatchGoal({ goalId: goal.id, product, label }) }, [out, product]) // eslint-disable-line react-hooks/exhaustive-deps
  const [watching, setWatching] = useState(() => (product ? isWatched(product) : false))
  useEffect(() => { if (product) setWatching(isWatched(product)) }, [out, product])
  if (!goal || (!force && !goalCardIssue(goal))) return null
  const saved = savedNim(goal)
  const locked = payLockedFor(goal.id) // a payment with an unknown outcome must settle first
  const getBack = () => {
    if (goal.status === 'ready') {
      const g = getGoal(address, goal.id)
      updateGoal(address, goal.id, readyReturnPatch(g, savedNim(g)))
      toast(t('withdraw_done', { nim: fmtNim(saved, lang) }))
      reset('home')
    } else {
      go('unlock', { goalId: goal.id, mode: 'withdraw' })
    }
  }
  const toggleWatch = () => {
    if (!product) return
    if (watching) { watchRemove(product); setWatching(false) }
    else { watchAdd({ product, label, goalId: goal.id }); setWatching(true) }
  }
  const actions = []
  if (!locked) actions.push({ label: t('avail_change'), onClick: () => go('catalog', { changeFor: goal.id }) })
  if (!locked && saved > 0) actions.push({ label: t('manage_back'), onClick: getBack })
  return (
    <Notice tone="info" title={t(out ? 'so_goal_title' : 'avail_title', { brand: goal.brandName })} sub={t(out ? 'so_goal_sub' : 'avail_sub')} actions={actions}>
      {out && product && (
        <p className="so-watch">
          <span className="so-watch-ic" aria-hidden="true"><Icon name="bell" size={14} stroke={2.4} /></span>
          <span>{t(watching ? 'so_watch' : 'so_watch_off', { brand: goal.brandName })}</span>
          <button type="button" className="so-stop" onClick={toggleWatch}>{t(watching ? 'so_stop' : 'so_notify')}</button>
        </p>
      )}
    </Notice>
  )
}
