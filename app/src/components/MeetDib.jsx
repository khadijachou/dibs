// "Meet Dib": the item for the Dibs 2.0 What's new sheet (defined in the release step, not shown yet). Dib waves, says
// his hello line (ob2_hello), and the screen 1 voice plays once when it mounts. It reuses the onboarding speech bubble
// (DibBubble), so the sound rules, the speaker badge and the autoplay-blocked pulse are exactly the same as screen 1:
// Sound off silences him, a blocked autoplay pulses the badge, a tap on the bubble replays. Display only.
import { useApp } from '../App.jsx'
import { DibBubble } from './ObFrame.jsx'

export default function MeetDib() {
  const { t } = useApp()
  return (
    <div className="meet-dib">
      <h2 className="meet-dib-t">{t('news_dib_t')}</h2>
      <DibBubble pose="wave" size={120} screen={1} line={t('ob2_hello')} layout="big" />
    </div>
  )
}
