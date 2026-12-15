import { useApp } from '../App.jsx'
import { progress } from '../lib/goals.js'
import { useMilestone } from '../lib/milestones.js'
import { getName } from '../lib/name.js'
import { ChunkyCard } from './chunky.jsx'
import { Dib } from './Dib.jsx'

// Only while saving: a goal being unlocked or bought has nothing left to celebrate.
export function useGoalMilestone(goal) {
  return useMilestone(goal?.id, goal ? progress(goal) : 0, goal?.status === 'saving')
}

// "Halfway, Sam." / "Halfway." Dibs 2.0 part 27b: a chunky card like the reward popup, Dib cheering on the top edge, the
// percent in coral Poppins 800 48, the same line below. Same text (ms_25/50/75, with the name variant) and the same
// ms-in entrance; the ring pulse is still CSS (.ms-pulse on GoalRing), off under reduced motion.
export function MilestoneLine({ milestone }) {
  const { t } = useApp()
  if (!milestone) return null
  const name = getName()
  return (
    <ChunkyCard className="ms-pop" role="status">
      <Dib pose="cheer" size={72} className="ms-pop-dib" />
      <b className="ms-pop-pct" aria-hidden="true">{milestone}%</b>
      <span className="ms-pop-txt">{t(`ms_${milestone}${name ? '_name' : ''}`, { name })}</span>
    </ChunkyCard>
  )
}
