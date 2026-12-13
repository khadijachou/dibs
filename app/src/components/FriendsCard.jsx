// The Friends card on Home (Dibs 2.0): the invitation to turn on Friends that used to be a slide in onboarding. Shown
// once (lib/friendsCard.js) to a phone that finished the 2.0 onboarding, has Friends off and has at least one goal.
// Turn on Friends opens the existing TurnOnSheet; the cross just closes it. Either way the card is hidden for good
// (dibs.friendsCard = 'done'). Display only: it changes nothing on the Friends server and never calls turn-on itself.
import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { Avatar } from './Avatar.jsx'
import { Icon } from './ui.jsx'
import { TurnOnSheet } from './FriendsParts.jsx'
import { isOn, FRIENDS_EVENT } from '../lib/friends.js'
import { showFriendsCard, ob2Done, friendsCardDone, markFriendsCardDone } from '../lib/friendsCard.js'

// The friends illustration (recreated from the old onboarding slide): a wrapped gift card with two avatars and a heart
// between them. Decorative; the card scales it down into its left column (.frd-card-ill).
export function FriendsIll() {
  const { t } = useApp()
  return (
    <div className="ill-friends">
      <div className="gcard gift">
        <span className="gc-label">{t('ob_gift')}</span>
        <i className="rb" aria-hidden="true" />
        <i className="bow" aria-hidden="true"><i className="knot" /></i>
      </div>
      <div className="if-av">
        <Avatar seed="dibs-onb-friend-a" size={64} />
        <span className="if-heart"><Icon name="heartFilled" size={20} /></span>
        <Avatar seed="dibs-onb-friend-b" size={64} />
      </div>
    </div>
  )
}

export default function FriendsCard({ goals }) {
  const { t } = useApp()
  const [friendsOn, setFriendsOn] = useState(() => isOn())
  const [done, setDone] = useState(() => friendsCardDone())
  const [sheet, setSheet] = useState(false)
  // Friends turning on elsewhere (or the state changing) hides the card at once.
  useEffect(() => {
    const on = () => setFriendsOn(isOn())
    window.addEventListener(FRIENDS_EVENT, on)
    return () => window.removeEventListener(FRIENDS_EVENT, on)
  }, [])
  const close = () => { markFriendsCardDone(); setDone(true) }
  const open = () => { markFriendsCardDone(); setDone(true); setSheet(true) }
  const visible = showFriendsCard({ ob2: ob2Done(), friendsOn, goals, done })
  return (
    <>
      {visible && (
        <section className="card frd-card">
          <button type="button" className="frd-card-x" aria-label={t('ob_close')} onClick={close}>×</button>
          <div className="frd-card-ill" aria-hidden="true"><FriendsIll /></div>
          <div className="frd-card-tx">
            <b>{t('ob_4t')}</b>
            <p className="small">{t('ob_4s')}</p>
            <button type="button" className="btn" onClick={open}>{t('frd_turn_on')}</button>
          </div>
        </section>
      )}
      {sheet && <TurnOnSheet onClose={() => setSheet(false)} />}
    </>
  )
}
