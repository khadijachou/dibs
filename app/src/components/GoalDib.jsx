// Dibs 2.0 part 8a: Dib's line under the top card on Goal details. The weekly plan's status sentence now lives in Dib's
// speech bubble (it was the green-dot line in the plan card). Display only: lib/goalDibLine.js (pure, tested) picks the
// pose and the i18n key + vars; here we translate and paint the {amount} and {date} parts coral, exactly as the plan
// sentence read. No row when goalDibLine returns null (unlocking, ready, redeemed, withdrawn), so there is never an
// empty bubble. No voice.
import { useApp } from '../App.jsx'
import { DibSays } from './chunky.jsx'
import { Dib } from './Dib.jsx'
import { fmtNim, fmtDate } from '../lib/format.js'
import { goalDibLine } from '../lib/goalDibLine.js'

// A marker wrapped around the amount and date values before t() substitutes them, so the coral span survives any
// placeholder order and the fr no-break spaces. Marked runs are split back out into <b> (chunky.css paints
// .chunk-says-line b coral). The marker is a control char that never appears in copy.
const MARK = String.fromCharCode(1)
const wrap = (v) => `${MARK}${v}${MARK}`
const SPLIT = new RegExp(`${MARK}([^${MARK}]*)${MARK}`, 'g')

function coralParts(str) {
  const out = []
  let last = 0
  let m
  let i = 0
  SPLIT.lastIndex = 0
  while ((m = SPLIT.exec(str))) {
    if (m.index > last) out.push(str.slice(last, m.index))
    out.push(<b key={i++}>{m[1]}</b>)
    last = SPLIT.lastIndex
  }
  if (last < str.length) out.push(str.slice(last))
  return out
}

export function DibRow({ goal, plan }) {
  const { t, lang } = useApp()
  const line = goalDibLine(goal, plan)
  if (!line) return null
  const { pose, key, vars } = line
  const sub = {}
  if (vars.amount != null) sub.amount = wrap(fmtNim(vars.amount, lang))
  if (vars.date) sub.date = wrap(fmtDate(vars.date, lang))
  if (vars.n != null) sub.n = vars.n
  const text = coralParts(t(key, sub))
  return (
    <DibSays className="goal-dib" layout="side" size={60} art={<Dib pose={pose} size={60} />} text={<>{text}</>} />
  )
}
