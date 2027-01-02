// The goal ring's waiting-segment geometry (v2.2.2 "ring join" fix). The coral progress arc is drawn with a round line
// cap, so it reaches stroke/2 past its value; the light mint "a friend is chipping in" segment that follows must start
// after that cap, or the round end and the segment overlap. Pure and in pathLength units (the ring uses pathLength 100
// over radius R = 52). CAP is that round-cap overhang in pathLength units, with a small 1.15 cushion for the join.
export const R = 52

// The segment to draw after the staked arc, or null when there is nothing to show (segPct at or below the cap: the
// whole segment would sit under the coral round cap). `pct` is 0..1 (staked progress), `segPct` is the waiting length in
// pathLength units, `stroke` the ring stroke width. Returns { length, offset } for the dash array and offset, butt-capped.
export function ringWaitSegment(pct, segPct, stroke) {
  const cap = ((stroke / 2) / (2 * Math.PI * R)) * 100 * 1.15
  if (!(segPct > cap)) return null
  return { length: Math.max(0, segPct - cap), offset: -(pct * 100 + cap), cap }
}
