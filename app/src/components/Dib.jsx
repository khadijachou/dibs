// Dib, the squirrel guide in onboarding (Dibs 2.0). One <Dib pose=… size=…>:
//   wave | plan | stash | cheer: the matching pose SVG from public/dib/{pose}-{light|dark}.svg, picked by the look in
//     effect (useThemeLook). The files are drawn by the designer; we never recolour or redraw them.
//   mascot: the logo v3 squirrel mark (components/ui.jsx Mascot), for a plain Dib with no pose.
//   mascot-hat: the holiday squirrel (Dib in his hat, components/ui.jsx MascotHat) for the Home holiday line (2.1.12).
// Decorative, so aria-hidden. Sized by a square box; the pose SVGs keep their own aspect inside it (xMidYMid meet).
import { Mascot, MascotHat, useThemeLook } from './ui.jsx'

const POSES = ['wave', 'plan', 'stash', 'cheer']

export function Dib({ pose = 'wave', size = 160, className = '' }) {
  const look = useThemeLook()
  if (pose === 'mascot-hat') {
    return <span className={`dib dib-m ${className}`} style={{ width: size, height: size }} aria-hidden="true"><MascotHat /></span>
  }
  if (pose === 'mascot' || !POSES.includes(pose)) {
    return <span className={`dib dib-m ${className}`} style={{ width: size, height: size }} aria-hidden="true"><Mascot /></span>
  }
  return <img className={`dib ${className}`} src={`/dib/${pose}-${look}.svg`} width={size} height={size} alt="" aria-hidden="true" />
}
