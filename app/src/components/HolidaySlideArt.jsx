// v1.11.1 part 3 "Holiday slide": the art behind the Home carousel's holiday slide. Three wrapped gift boxes in the
// brand colours (coral, butter, mint) stood side by side in the RIGHT half over a plain ink field, so the title on the
// left (capped at 55 %) never crosses a box or a ribbon. A few static butter sparkles sit above them. No photo, no
// brand, no character, no snow, no countdown, no religious or national symbol, and no white ribbon (the mint box's
// ribbon is ink). Nothing animates. aria-hidden: the slide text carries the meaning. viewBox is 16:9 like the slide,
// so the SVG fills it with no crop.
const INK = '#23212B'
const CORAL = '#E8482A'
const BUTTER = '#FFC94D'
const MINT = '#15896A'

// One wrapped box: body, a slightly overhanging lid, a cross ribbon and a small two-loop bow, the box in `fill` and
// every ribbon in `tie`. Drawn from a top-left corner (x, y) with width w and height h.
function Box({ x, y, w, h, fill, tie }) {
  const cx = x + w / 2
  const lid = 4
  const bow = y - lid - 1
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="1.5" fill={fill} />
      <rect x={x - 2} y={y - lid} width={w + 4} height={lid + 2} rx="1.5" fill={fill} />
      <rect x={x} y={y + h * 0.5 - 1.6} width={w} height="3.2" fill={tie} />
      <rect x={cx - 1.6} y={y - lid} width="3.2" height={h + lid} fill={tie} />
      <path d={`M${cx} ${bow} L ${cx - 8} ${bow - 4} L ${cx - 8} ${bow + 4} Z`} fill={tie} />
      <path d={`M${cx} ${bow} L ${cx + 8} ${bow - 4} L ${cx + 8} ${bow + 4} Z`} fill={tie} />
      <circle cx={cx} cy={bow} r="1.9" fill={tie} />
    </g>
  )
}

// A four-point butter sparkle (static, never animates).
function Spark({ x, y, r }) {
  const s = r * 0.28
  return <path fill={BUTTER} d={`M${x} ${y - r} L ${x + s} ${y - s} L ${x + r} ${y} L ${x + s} ${y + s} L ${x} ${y + r} L ${x - s} ${y + s} L ${x - r} ${y} L ${x - s} ${y - s} Z`} />
}

export default function HolidaySlideArt() {
  return (
    <svg className="promo-hol-art" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect x="0" y="0" width="160" height="90" fill={INK} />
      {/* The whole group starts past 62 % of the width (leftmost lid at x=100) so it stays well clear of the title, which
          is held to the left 55 %. mint sits behind, drawn first. */}
      <Box x={118} y={43} w={17} h={27} fill={MINT} tie={INK} />
      <Box x={102} y={49} w={18} h={21} fill={CORAL} tie={BUTTER} />
      <Box x={136} y={51} w={18} h={19} fill={BUTTER} tie={CORAL} />
      <Spark x={108} y={20} r={3.2} />
      <Spark x={151} y={28} r={2.5} />
      <Spark x={140} y={15} r={2.1} />
    </svg>
  )
}
