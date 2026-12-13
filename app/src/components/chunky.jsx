// Dibs 2.0 chunky components: the shared, bordered-with-a-solid-bottom-edge pieces the v2 screens are built from
// (cards, buttons, chips, the header stats, progress tracks, the milestone path, and Dib with a speech bubble).
// Edge and track colours come from CSS vars (--chunk-edge, --chunk-track), set per theme in chunky.css.
// Display only: these draw, they never touch the chain, storage or the network.
import { forwardRef } from 'react'
import { BrandLogo, Icon, Mascot } from './ui.jsx'
import { milestoneNodes, chipClass, MILESTONES } from '../lib/chunky.js'

// A card: 2px border, a solid 4px bottom edge (no blur), radius 20.
export function ChunkyCard({ as: Tag = 'div', className = '', children, ...rest }) {
  return <Tag className={`chunk-card${className ? ` ${className}` : ''}`} {...rest}>{children}</Tag>
}

// A button that sits on a solid edge and sinks onto it when pressed.
// variant: primary (coral) | secondary (card) | dashed (outline, no edge). size: 52 | 56.
// Forwards a ref to the button (the Home Add button measures its caption through it).
export const ChunkyButton = forwardRef(function ChunkyButton({ variant = 'primary', size = 52, className = '', children, type = 'button', ...rest }, ref) {
  return (
    <button ref={ref} type={type} className={`chunk-btn chunk-btn-${variant} s${size}${className ? ` ${className}` : ''}`} {...rest}>
      {children}
    </button>
  )
})

// A choice chip: a logo tile, a label and a value. selected = coral border, coral value, a coral tint. Presses like
// a button. Pass a brand (drawn with BrandLogo) or a ready-made logo node.
export function Chip({ brand, logo, label, value, selected = false, className = '', ...rest }) {
  return (
    <button type="button" className={`${chipClass(selected)}${className ? ` ${className}` : ''}`} aria-pressed={selected} {...rest}>
      <span className="chunk-chip-logo" aria-hidden="true">{logo || (brand && <BrandLogo brand={brand} />)}</span>
      {label != null && <span className="chunk-chip-lab">{label}</span>}
      {value != null && <b className="chunk-chip-val">{value}</b>}
    </button>
  )
}

// A header stat: an icon tile, a value, and an optional muted second value. No border. Rendered as a button when it
// has an onClick (the header stats open a screen), else a plain span.
export function StatItem({ tile, value, sub, className = '', onClick, ...rest }) {
  const cls = `chunk-stat${className ? ` ${className}` : ''}`
  const inner = (
    <>
      <span className="chunk-stat-tile" aria-hidden="true">{tile}</span>
      <span className="chunk-stat-val"><b>{value}</b>{sub != null && <em>{sub}</em>}</span>
    </>
  )
  if (onClick) return <button type="button" className={cls} onClick={onClick} {...rest}>{inner}</button>
  return <span className={cls} {...rest}>{inner}</span>
}

// A progress track: a track with a coral (or given) fill carrying a soft top highlight, and an optional centred label.
// fillStyle merges into the fill's inline style (the Profile XP bar passes a width transition for the level-up fill).
export function ProgressTrack({ percent = 0, color = '#E8482A', label, fillStyle, className = '', ...rest }) {
  const w = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0))
  return (
    <div className={`chunk-track${className ? ` ${className}` : ''}`} {...rest}>
      <i className="chunk-track-fill" style={{ width: `${w}%`, background: color, ...fillStyle }} />
      {label != null && <span className="chunk-track-lab">{label}</span>}
    </div>
  )
}

// The milestone path: the fill reaches `percent`, with a node at each threshold. Passed = coral tick, next = coral
// outline with its % in coral, later = muted %, last (100) = butter with the gift. States from lib/chunky.js.
// pop: the thresholds crossed since Home last showed this goal (lib/dibMoments.js takePathCrossings). Each listed node
// scales 0.6 -> 1.15 -> 1 and bursts eight coral/butter sparkles, once. Empty (the default, and always under reduced
// motion) means no pop: the node just shows its state.
export function MilestonePath({ percent = 0, thresholds = MILESTONES, color = '#E8482A', pop = [], className = '', ...rest }) {
  const w = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0))
  const nodes = milestoneNodes(percent, thresholds)
  return (
    <div className={`chunk-path${className ? ` ${className}` : ''}`} {...rest}>
      <div className="chunk-path-track"><i style={{ width: `${w}%`, background: color }} /></div>
      {nodes.map(({ threshold, state }) => {
        const popping = pop.includes(threshold)
        return (
          <div key={threshold} className={`chunk-node is-${state}${popping ? ' chunk-node-pop' : ''}`} style={{ left: `${threshold}%` }}>
            <span>{state === 'last'
              ? <Icon name="gift" size={18} stroke={2.4} />
              : state === 'passed'
                ? <Icon name="check" size={18} stroke={3} />
                : `${threshold}%`}</span>
            {popping && <i className="chunk-spark" aria-hidden="true">{Array.from({ length: 8 }).map((_, k) => <b key={k} style={{ '--a': `${k * 45}deg` }} />)}</i>}
          </div>
        )
      })}
    </div>
  )
}

// Dib with a speech bubble. layout 'side' (Dib left, tail points left) or 'big' (Dib below, tail points down).
// text may carry a coral-highlighted part: pass a string, or a node (e.g. <>Steam is <b>68%</b> there</>).
// art replaces the plain Mascot with a pose node when Dib reacts to a moment (Dibs 2.0 part 4c); pop plays the pose pop
// (off under reduced motion). voice keeps the sound key on the element.
export function DibSays({ pose, text, layout = 'side', size = 104, voice, art = null, pop = false, className = '', children }) {
  return (
    <div className={`chunk-says chunk-says-${layout}${pop ? ' chunk-says-pop' : ''}${className ? ` ${className}` : ''}`} data-voice={voice || undefined} data-pose={pose || undefined}>
      <span className="chunk-says-art" aria-hidden="true" style={{ height: size }}>{art || <Mascot className="chunk-says-m" />}</span>
      <div className="chunk-says-bubble">
        <p className="chunk-says-line">{text}{children}</p>
      </div>
    </div>
  )
}
