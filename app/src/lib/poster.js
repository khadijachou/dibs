// Share on X: a 1080 x 1350 PNG poster of one badge, drawn on the phone. Nothing goes to our server.
import { medalSvg } from '../components/Badge.jsx'
import { CORAL, CREAM } from '../components/ui.jsx'
import { WORDMARK } from '../components/logoArt.js'
import { copyText } from './clipboard.js'
import { OPEN_IN_NIMIQ_PAY } from './config.js'
import { chartSeries, thinSegment } from './earnLog.js'
import { fmtNim } from './format.js'
import { yearCardTiles, yearPosterStats } from './yearPoster.js'

const W = 1080
const H = 1350
// The link under a shared badge or month image opens Dibs in Nimiq Pay in one tap (lib/config.js).
const SITE = OPEN_IN_NIMIQ_PAY
const HANDLE = '@calldibs_app'
const BUTTER = '#FFC94D'

// The poster title never carries an exclamation mark ("Dibs!" and "¡Dibs!" become "Dibs").
export const posterTitle = (name) => String(name).replace(/[!¡]/g, '').trim()

function svgImage(markup) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
  })
}

// The "dibs" wordmark as SVG markup from the v3 asset (public/dibs-logo-v3/wordmark-on-light.svg, the traced paths in
// logoArt.js, never redrawn). mono paints the whole wordmark one colour (for the coral top half of the year image, a
// cream wordmark); the default keeps the coral "d" and the cream "ibs" (posters are on dark). The height is recomputed
// from this viewBox ratio (WM_RATIO) at each call so the art is not stretched.
export const WM_RATIO = (() => { const [, , w, h] = WORDMARK.viewBox.split(/\s+/).map(Number); return h / w })()
// mono paints the whole wordmark one colour; otherwise the "d" is coral and the "ibs" is `ibs` (cream on dark posters,
// ink on the cream year card). Never redrawn: the paths are the traced v3 asset (logoArt.js).
const wordmarkSvg = (mono, ibs = CREAM) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${WORDMARK.viewBox}">`
  + WORDMARK.groups.map((g) => `<path transform="${g.transform}" fill="${mono || (g.role === 'ibs' ? ibs : CORAL)}" d="${g.d}"/>`).join('')
  + '</svg>'

// One line, shrunk until it fits maxWidth.
function fitText(ctx, text, { weight, size, family, maxWidth }) {
  let s = size
  do { ctx.font = `${weight} ${s}px ${family}`; s -= 2 } while (ctx.measureText(text).width > maxWidth && s > 24)
}

function wrap(ctx, text, maxWidth) {
  const lines = []
  let line = ''
  for (const word of String(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word } else line = next
  }
  if (line) lines.push(line)
  return lines
}

// chips: short labels under the line: the level and the rank (App.jsx shareBadge).
export async function drawPoster({ name, badgeId, t, chips = [] }) {
  try {
    await Promise.all(['700 92px Poppins', '600 40px Inter', '400 38px Inter'].map((f) => document.fonts.load(f)))
    await document.fonts.ready
  } catch { /* system fonts then */ }
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#1B1920'
  ctx.fillRect(0, 0, W, H)

  const medalW = 400
  const medalH = Math.round(medalW * 24 / 27)
  const medalTop = 330
  const cy = medalTop + medalH / 2
  const glow = ctx.createRadialGradient(W / 2, cy, 0, W / 2, cy, 520)
  glow.addColorStop(0, 'rgba(232,72,42,.18)')
  glow.addColorStop(1, 'rgba(232,72,42,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = CREAM
  const who = name || t('poster_someone')
  fitText(ctx, who, { weight: 700, size: 92, family: 'Poppins, sans-serif', maxWidth: 960 })
  ctx.fillText(who, W / 2, 190)

  ctx.fillStyle = BUTTER
  ctx.font = '600 40px Inter, sans-serif'
  ctx.fillText(t('poster_awarded'), W / 2, 262)

  const medal = await svgImage(medalSvg(badgeId, true, medalW))
  ctx.drawImage(medal, (W - medalW) / 2, medalTop, medalW, medalH)

  let y = medalTop + medalH + 130
  ctx.fillStyle = CREAM
  const title = posterTitle(t(`badge_${badgeId}`))
  fitText(ctx, title, { weight: 700, size: 88, family: 'Poppins, sans-serif', maxWidth: 960 })
  ctx.fillText(title, W / 2, y)

  y += 78
  ctx.fillStyle = '#c9c6d0'
  ctx.font = '400 38px Inter, sans-serif'
  for (const line of wrap(ctx, t(`badge_${badgeId}_done`), 840)) { ctx.fillText(line, W / 2, y); y += 52 }

  if (chips.length) {
    y += 24
    ctx.font = '600 30px Inter, sans-serif'
    const pads = chips.map((c) => ctx.measureText(c).width + 48)
    let x = (W - (pads.reduce((s, p) => s + p, 0) + 16 * (chips.length - 1))) / 2
    chips.forEach((c, i) => {
      ctx.fillStyle = '#2a2733'
      ctx.beginPath()
      ctx.roundRect(x, y - 38, pads[i], 56, 28)
      ctx.fill()
      ctx.fillStyle = CREAM
      ctx.fillText(c, x + pads[i] / 2, y)
      x += pads[i] + 16
    })
  }

  // Bottom: the wordmark on the left, the handle and the tagline on the right.
  const wmW = Math.round(64 * 360 / 139)
  const wmH = Math.round(wmW * WM_RATIO)
  const bottom = H - 90
  ctx.drawImage(await svgImage(wordmarkSvg()), 90, bottom - wmH, wmW, wmH)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#b9b5c2'
  ctx.font = '600 30px Inter, sans-serif'
  ctx.fillText(HANDLE, W - 90, bottom - 34)
  ctx.font = '400 26px Inter, sans-serif'
  ctx.fillText(t('tagline'), W - 90, bottom)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Poster failed'))), 'image/png'))
}

export const shareText = (badgeId, t) =>
  `${t('share_badge_text', { badge: t(`badge_${badgeId}`), done: t(`badge_${badgeId}_done`) })}\n${SITE}`

// ---------------------------------------------------------------------------
// Share your month (v1.3.0): a 1080 x 1350 image of this month's saving. Fixed dark colours in both themes. Totals only:
// it draws the numbers from lib/insights.js monthShareStats and brand logos the app already ships, never an address, a
// balance, a fiat value, a code or a user-typed goal name.
const SECONDARY = '#c9c6d0'
const SMALL = '#9a97a6'
const MINT = '#2bc48f'

function loadImage(src) {
  return new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src })
}

// The month-image text: the tagline's last sentence in mint, the rest in cream, centred on one line.
function drawTagline(ctx, t) {
  const full = t('tagline')
  const i = full.lastIndexOf('. ')
  const rest = i >= 0 ? full.slice(0, i + 2) : ''
  const last = i >= 0 ? full.slice(i + 2) : full
  ctx.font = '600 32px Inter, sans-serif'
  ctx.textAlign = 'left'
  const wRest = ctx.measureText(rest).width
  const wLast = ctx.measureText(last).width
  let x = (W - (wRest + wLast)) / 2
  const y = H - 80
  ctx.fillStyle = CREAM
  ctx.fillText(rest, x, y)
  ctx.fillStyle = MINT
  ctx.fillText(last, x + wRest, y)
  ctx.textAlign = 'center'
}

// stats: lib/insights.js monthShareStats. monthLabel: the month and year in the app's language (no day). logos: up to
// six { logo?, bg, fg, letter } from the goals saved this month (the screen resolves them; the poster never sees a name).
// Dibs 2.0 part 27a: the same cream poster as the year image and the on-screen ShareMonth card (a cream card with a
// coral border and a solid coral bottom edge, Dib cheering, the on-cream wordmark, the amount in ink with a coral unit,
// coral week bars, the chips that apply and the tagline in coral). Only numbers, brand logos, the wordmark, Dib and the
// tagline: never a name, an address, a code or a typed goal title. A logo or Dib that fails to load is drawn around.
export async function drawMonthPoster({ stats, monthLabel, logos = [], t, lang }) {
  try {
    await Promise.all(['800 120px Poppins', '700 56px Poppins', '700 40px Poppins', '600 40px Inter', '400 36px Inter'].map((f) => document.fonts.load(f)))
    await document.fonts.ready
  } catch { /* system fonts then */ }
  const [dib, wordmark] = await Promise.all([
    loadImage('/dib/cheer-light.svg'),
    svgImage(wordmarkSvg(null, INK)).catch(() => null),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = INK
  ctx.fillRect(0, 0, W, H)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  // The cream card: a solid coral bottom edge, the cream fill, the coral border.
  const cardX = 56, cardY = 150, cardW = W - 112, cardH = 1020, R = 56, B = 12
  roundRect(ctx, cardX, cardY + 22, cardW, cardH, R); ctx.fillStyle = EDGE; ctx.fill()
  roundRect(ctx, cardX, cardY, cardW, cardH, R); ctx.fillStyle = CREAM; ctx.fill()
  ctx.lineWidth = B; ctx.strokeStyle = CORAL
  roundRect(ctx, cardX + B / 2, cardY + B / 2, cardW - B, cardH - B, R - B / 2); ctx.stroke()

  const inX = cardX + 70
  const inW = cardW - 140

  // Top row: Dib cheering (light pose), then the wordmark on cream, the title and the month.
  const topY = cardY + 66
  const dibSize = 190
  if (dib) ctx.drawImage(dib, inX, topY, dibSize, dibSize)
  const headX = inX + dibSize + 32
  const wmW = 210, wmH = Math.round(wmW * WM_RATIO)
  if (wordmark) ctx.drawImage(wordmark, headX, topY + 28, wmW, wmH)
  ctx.fillStyle = INK; ctx.font = '700 40px Poppins, sans-serif'
  ctx.fillText(posterTitle(t('img_title')), headX, topY + 28 + wmH + 54)
  ctx.fillStyle = INK_SOFT; ctx.font = '600 32px Inter, sans-serif'
  ctx.fillText(monthLabel, headX, topY + 28 + wmH + 102)

  // The NIM saved (ink) with the unit in coral, then the "saved this month" line.
  let y = topY + dibSize + 110
  const num = fmtNim(stats.nim, lang)
  fitText(ctx, `${num} NIM`, { weight: 800, size: 110, family: 'Poppins, sans-serif', maxWidth: inW })
  ctx.fillStyle = INK; ctx.fillText(num, inX, y)
  const nw = ctx.measureText(num).width
  ctx.fillStyle = CORAL; ctx.font = '700 52px Poppins, sans-serif'
  ctx.fillText(' NIM', inX + nw, y)
  y += 60
  ctx.fillStyle = INK_SOFT; ctx.font = '400 38px Inter, sans-serif'
  ctx.fillText(t('img_saved_sub'), inX, y)

  // The 8 week bars: coral with a darker bottom edge, an empty week a cream track.
  const gap = 16
  const barW = (inW - gap * 7) / 8
  const base = y + 210
  const maxH = 150
  const max = Math.max(1, ...stats.weekly)
  stats.weekly.forEach((n, i) => {
    const h = n > 0 ? Math.max(16, Math.round((n / max) * maxH)) : 10
    const x = inX + i * (barW + gap)
    roundRect(ctx, x, base - h, barW, h, 8)
    ctx.fillStyle = n > 0 ? CORAL : '#efe0cf'; ctx.fill()
    if (n > 0) { ctx.fillStyle = EDGE; roundRect(ctx, x, base - 8, barW, 8, 8); ctx.fill() }
  })

  // The chips that apply (no chip for a zero): weeks saved, goals, then the goal logos.
  y = base + 70
  const chipH = 64
  let cx = inX
  if (stats.weeksSaved > 0) cx += await drawCreamChip(ctx, { x: cx, y, h: chipH, text: t('img_weeks', { n: stats.weeksSaved }) }) + 14
  if (stats.goalsCount > 0) cx += await drawCreamChip(ctx, { x: cx, y, h: chipH, text: `${stats.goalsCount} ${t(stats.goalsCount === 1 ? 'img_goals_one' : 'img_goals_other')}` }) + 14
  if (logos.length) await drawLogosChip(ctx, { x: cx, y, h: chipH, logos: logos.slice(0, 5) })

  // The tagline in coral at the foot of the card.
  ctx.fillStyle = CORAL; ctx.font = '800 40px Poppins, sans-serif'
  fitText(ctx, t('tagline'), { weight: 800, size: 40, family: 'Poppins, sans-serif', maxWidth: inW })
  ctx.fillStyle = CORAL
  ctx.fillText(t('tagline'), inX, cardY + cardH - 66)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Poster failed'))), 'image/png'))
}

// A white chip with a soft bottom edge and the #e6dccf border, text only (reuses the year poster's chip look). Returns
// its width so chips can be laid out left to right.
async function drawCreamChip(ctx, { x, y, h, text }) {
  ctx.font = '700 32px Poppins, sans-serif'; ctx.textBaseline = 'middle'
  const padX = 22
  const w = padX * 2 + ctx.measureText(text).width
  roundRect(ctx, x, y + 5, w, h, 16); ctx.fillStyle = '#e6dccf'; ctx.fill()
  roundRect(ctx, x, y, w, h, 16); ctx.fillStyle = '#ffffff'; ctx.fill()
  ctx.lineWidth = 4; ctx.strokeStyle = '#e6dccf'; ctx.stroke()
  ctx.fillStyle = INK; ctx.fillText(text, x + padX, y + h / 2 + 1)
  ctx.textBaseline = 'alphabetic'
  return w
}

// A white chip holding up to five goal logos (official logos only; a letter plate for a brand with no logo file).
async function drawLogosChip(ctx, { x, y, h, logos }) {
  const padX = 16, gap = 10, ls = 40
  const w = padX * 2 + logos.length * ls + (logos.length - 1) * gap
  roundRect(ctx, x, y + 5, w, h, 16); ctx.fillStyle = '#e6dccf'; ctx.fill()
  roundRect(ctx, x, y, w, h, 16); ctx.fillStyle = '#ffffff'; ctx.fill()
  ctx.lineWidth = 4; ctx.strokeStyle = '#e6dccf'; ctx.stroke()
  let tx = x + padX
  const ly = y + (h - ls) / 2
  for (const g of logos) {
    const img = g.logo ? await loadImage(g.logo) : null
    ctx.save(); roundRect(ctx, tx, ly, ls, ls, 10); ctx.clip()
    if (img) { ctx.fillStyle = '#fff'; ctx.fillRect(tx, ly, ls, ls); ctx.drawImage(img, tx + 4, ly + 4, ls - 8, ls - 8) }
    else {
      ctx.fillStyle = g.bg || '#35323f'; ctx.fillRect(tx, ly, ls, ls)
      ctx.fillStyle = g.fg || '#ffffff'; ctx.font = '700 22px Poppins, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(String(g.letter || '?').toUpperCase(), tx + ls / 2, ly + ls / 2 + 1)
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
    }
    ctx.restore()
    tx += ls + gap
  }
}

export const monthShareText = (monthLabel, t) => `${t('img_title')}, ${monthLabel}\n${SITE}`

// Shares the month image through the same path as a badge: the system share sheet with the file where possible, else
// save + open the X post page. Returns 'shared' | 'cancelled' | 'fallback' | 'failed' (App.jsx then runs the confirm
// step, which grants the +30 XP once a month). The post text carries no numbers, address or code.
export async function shareMonth({ stats, monthLabel, logos, t, lang, toast }) {
  try {
    const text = monthShareText(monthLabel, t)
    const copied = copyText(text)
    const filename = `dibs-month-${stats.monthKey}.png`
    if (canShareFiles()) {
      const blob = await drawMonthPoster({ stats, monthLabel, logos, t, lang })
      const file = new File([blob], filename, { type: 'image/png' })
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text }); return 'shared' } catch (e) { if (e?.name === 'AbortError') return 'cancelled' }
      }
    }
    await copied
    try { download(await drawMonthPoster({ stats, monthLabel, logos, t, lang }), filename) } catch { /* the text is still copied */ }
    try { window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, '_blank', 'noopener') } catch { /* blocked */ }
    toast?.(t('share_badge_saved'))
    return 'fallback'
  } catch {
    return 'failed'
  }
}

// True when this phone can share the poster file through the system share sheet (navigator.share with a PNG file), the
// only path that returns a completion signal and so earns XP. The share buttons read it to show "+30 XP" only when a
// real share is possible; where it is false the share still runs as a copy + X-page fallback, with no XP.
export function canShareFiles() {
  try { return Boolean(navigator.canShare && navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] })) } catch { return false }
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

// a) The system share sheet with the image where the browser can share files. b) Otherwise: save the image, open the
// X post page, and say so. The post text is copied right at the tap in both cases (X sometimes drops shared text);
// the copy is not awaited before navigator.share, so the share stays inside the tap.
// Returns 'shared' (navigator.share resolved), 'cancelled' (AbortError), 'fallback' (copy + save + X page ran) or
// 'failed'. The caller marks Spread the word only for a real share (lib/badges.js shareEarns).
export async function shareBadge(badgeId, { t, name, toast, chips = [] }) {
  try {
    const text = shareText(badgeId, t)
    const copied = copyText(text)
    const filename = `dibs-badge-${badgeId}.png`
    if (canShareFiles()) {
      const blob = await drawPoster({ name, badgeId, t, chips })
      const file = new File([blob], filename, { type: 'image/png' })
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text }); return 'shared' } catch (e) { if (e?.name === 'AbortError') return 'cancelled' }
      }
    }
    await copied
    try { download(await drawPoster({ name, badgeId, t, chips }), filename) } catch { /* the text is still copied */ }
    try { window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, '_blank', 'noopener') } catch { /* blocked */ }
    toast?.(t('share_badge_saved'))
    return 'fallback'
  } catch {
    return 'failed'
  }
}

// ---------------------------------------------------------------------------
// Share your rewards (v1.10.2): a 1080 x 1350 image of the Rewards page's total and curve. Fixed dark colours in both
// themes, the same frame as the month image (wordmark on top, tagline at the bottom). Totals and the shape only: never a
// name, an address, a goal name, a brand or pool logo, a rate or a fiat value. The total is ALWAYS lib/earned.js.
const NNBSP = new RegExp(String.fromCharCode(0x202f), 'g')
// "Oct 26, 2026": the since date in the app's short month with the year (po_img_earned).
const imgSinceDate = (since, lang) =>
  new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(since)).replace(NNBSP, ' ')
// "Oct 26": the chart's start-date axis label, the same short date the Rewards page uses, no year.
const imgAxisDate = (ms, lang) =>
  new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric' }).format(new Date(ms)).replace(NNBSP, ' ')

// A darker mint for the dashed run, measured off the approved image; the solid line keeps the brighter MINT.
const DASH = '#2b9670'
const AXIS = '#adaab4'

// Draws the "Adding up" curve inside a box, to match the approved share image: a thin baseline under the whole chart,
// a mint dashed run from the start date to the first note, a thicker solid line with a mint gradient fill fading to
// nothing at the bottom, and a dot at today. The axis shows only the start date and po_today, both the same light grey.
// Pure canvas, from chartSeries (handles an ISO `since`).
function drawRewardsCurve(ctx, { points, since, total, now }, box, t, lang) {
  const { x, y, w, h } = box
  const cs = chartSeries(points, { since, total, now })
  const PAD = 18
  const sx = (at) => (cs.x1 === cs.x0 ? x + w : x + ((at - cs.x0) / (cs.x1 - cs.x0)) * w)
  const sy = (e) => y + PAD + (1 - Math.min(1, (e || 0) / cs.yMax)) * (h - 2 * PAD)
  const base = y + h - PAD
  const finite = (p) => Number.isFinite(sx(p.at)) && Number.isFinite(sy(p.earned))
  // A thin baseline under the whole chart, from the start date to today.
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(x, base + 1); ctx.lineTo(x + w, base + 1); ctx.stroke(); ctx.restore()
  // A mint dashed line between two measured points (the start-to-first-note run, and the continuation to the dot when
  // the solid is too thin to draw). Both ends are measured, so a dashed line stays honest.
  const drawDash = (a, b) => {
    ctx.save(); ctx.setLineDash([5, 16]); ctx.lineCap = 'round'; ctx.strokeStyle = DASH; ctx.lineWidth = 6
    ctx.beginPath(); ctx.moveTo(sx(a.at), sy(a.earned)); ctx.lineTo(sx(b.at), sy(b.earned)); ctx.stroke(); ctx.restore()
  }
  // The dashed run (mint), from the origin (earned 0) to the first note.
  if (cs.dashed && finite(cs.dashed.from) && finite(cs.dashed.to)) drawDash(cs.dashed.from, cs.dashed.to)
  // The solid runs with a mint gradient fill (strong near the line, fading to nothing at the bottom). A run only a day or
  // two wide (about 80 px on the 1080 image), or a single point, would read as a tall mint bar at this scale, so it draws
  // no fill and no line (the same idea as the Rewards page's thin rule). When the whole solid history is one such thin
  // run, the dashed line is continued from the first note to the dot at today, so the line meets the dot with no gap.
  const grad = ctx.createLinearGradient(0, y, 0, base)
  grad.addColorStop(0, 'rgba(43,196,143,.30)'); grad.addColorStop(1, 'rgba(43,196,143,0)')
  for (const seg of cs.segments) {
    const pts = seg.filter(finite)
    if (pts.length < 2) continue
    if (thinSegment(pts.length, sx(pts[pts.length - 1].at) - sx(pts[0].at), 80)) {
      if (cs.segments.length === 1 && cs.dashed) drawDash(pts[0], pts[pts.length - 1])
      continue
    }
    ctx.beginPath(); ctx.moveTo(sx(pts[0].at), base)
    for (const p of pts) ctx.lineTo(sx(p.at), sy(p.earned))
    ctx.lineTo(sx(pts[pts.length - 1].at), base); ctx.closePath()
    ctx.fillStyle = grad; ctx.fill()
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(sx(p.at), sy(p.earned)) : ctx.moveTo(sx(p.at), sy(p.earned))))
    ctx.strokeStyle = MINT; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke()
  }
  // The dot at today (larger, no ring).
  const last = cs.segments[cs.segments.length - 1]?.filter(finite).at(-1)
  if (last) { ctx.beginPath(); ctx.arc(sx(last.at), sy(last.earned), 13, 0, 2 * Math.PI); ctx.fillStyle = MINT; ctx.fill() }
  // The axis: the start date and po_today, both the same light grey, regular weight, at the chart edges.
  ctx.font = '400 30px Inter, sans-serif'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = AXIS
  ctx.textAlign = 'left'; ctx.fillText(imgAxisDate(cs.x0, lang), x, base + 52)
  ctx.textAlign = 'right'; ctx.fillText(t('po_today'), x + w, base + 52)
  ctx.textAlign = 'center'
}

export async function drawRewardsPoster({ earned, since, pool, points = [], t, lang, now = Date.now() }) {
  try {
    await Promise.all(['700 92px Poppins', '600 44px Poppins', '600 40px Inter', '400 36px Inter'].map((f) => document.fonts.load(f)))
    await document.fonts.ready
  } catch { /* system fonts then */ }
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#1B1920'; ctx.fillRect(0, 0, W, H)
  // A soft mint (teal) glow behind the top half, on the dark ink.
  const glow = ctx.createRadialGradient(W / 2, 400, 0, W / 2, 400, 680)
  glow.addColorStop(0, 'rgba(21,137,106,.26)'); glow.addColorStop(1, 'rgba(21,137,106,0)')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H)
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'

  // Wordmark at the top.
  const wmW = Math.round(70 * 360 / 139), wmH = Math.round(wmW * WM_RATIO)
  ctx.drawImage(await svgImage(wordmarkSvg()), (W - wmW) / 2, 96, wmW, wmH)

  // Label, then the big total in mint (whole NIM with its plus sign), then the earned-since line in near-white.
  ctx.fillStyle = SMALL; ctx.font = '600 38px Inter, sans-serif'
  ctx.fillText(t('po_img_label'), W / 2, 248)
  ctx.fillStyle = MINT
  const totalText = `+${fmtNim(Math.max(0, Number(earned) || 0), lang)} NIM`
  fitText(ctx, totalText, { weight: 700, size: 130, family: 'Poppins, sans-serif', maxWidth: 700 })
  ctx.fillText(totalText, W / 2, 388)
  ctx.fillStyle = CREAM
  fitText(ctx, t('po_img_earned', { date: imgSinceDate(since, lang) }), { weight: 400, size: 40, family: 'Inter, sans-serif', maxWidth: 980 })
  ctx.fillText(t('po_img_earned', { date: imgSinceDate(since, lang) }), W / 2, 462)

  // The curve (inset, x 130 to 950).
  drawRewardsCurve(ctx, { points, since, total: Math.max(0, Number(earned) || 0), now }, { x: 130, y: 535, w: 820, h: 382 }, t, lang)

  // The pool line, then the one small, dim note.
  ctx.fillStyle = CREAM
  const poolText = t('po_img_pool', { pool })
  fitText(ctx, poolText, { weight: 600, size: 40, family: 'Poppins, sans-serif', maxWidth: 940 })
  ctx.fillText(poolText, W / 2, 1049)
  ctx.fillStyle = '#86838f'
  fitText(ctx, t('po_img_note'), { weight: 400, size: 30, family: 'Inter, sans-serif', maxWidth: 980 })
  ctx.fillText(t('po_img_note'), W / 2, 1103)

  // The one-tap link (without https://), regular weight and light grey, sitting just above the tagline.
  ctx.fillStyle = SECONDARY
  fitText(ctx, SITE.replace(/^https?:\/\//, ''), { weight: 400, size: 30, family: 'Inter, sans-serif', maxWidth: 940 })
  ctx.fillText(SITE.replace(/^https?:\/\//, ''), W / 2, 1218)
  drawTagline(ctx, t)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Poster failed'))), 'image/png'))
}

export const rewardsShareText = (t) => `${t('po_share_text')}\n${SITE}`

// ---------------------------------------------------------------------------
// "Your year with Dibs" (Dibs 2.0 part 23): a 1080 x 1350 image drawn to match the on-screen poster card: a cream card
// with a coral border and a solid coral bottom edge, Dib cheering (the light pose), the v3 wordmark on cream, the title,
// the NIM saved, the chips that apply, and the tagline in coral. Only numbers, brand logos, the wordmark, Dib and the
// tagline: the data is yearPosterStats + yearCardTiles (colours and logo paths) and the plain counts; never a name, an
// address, a code or a typed goal title. A logo or Dib that fails to load is simply skipped (the share still goes out).
const INK = '#1B1920'
const EDGE = '#b02a10'
const CHIP_LINE = '#e6dccf'
const INK_SOFT = '#6b6676'

function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r) }

// One white chip: a rounded pill with a soft bottom edge, the #e6dccf border, an optional 46 px logo plate and the text.
async function drawChip(ctx, { x, y, h, text, logo }) {
  ctx.font = '700 34px Poppins, sans-serif'; ctx.textBaseline = 'middle'
  const padX = 24, gap = 14, ls = logo ? 46 : 0
  const tw = ctx.measureText(text).width
  const w = padX * 2 + (ls ? ls + gap : 0) + tw
  roundRect(ctx, x, y + 6, w, h, 18); ctx.fillStyle = CHIP_LINE; ctx.fill() // the solid bottom edge
  roundRect(ctx, x, y, w, h, 18); ctx.fillStyle = '#ffffff'; ctx.fill()
  ctx.lineWidth = 4; ctx.strokeStyle = CHIP_LINE; ctx.stroke()
  let tx = x + padX
  if (logo) {
    const img = await loadImage(logo)
    const ly = y + (h - ls) / 2
    if (img) { ctx.save(); roundRect(ctx, tx, ly, ls, ls, 12); ctx.clip(); ctx.fillStyle = '#fff'; ctx.fillRect(tx, ly, ls, ls); ctx.drawImage(img, tx + 5, ly + 5, ls - 10, ls - 10); ctx.restore() }
    tx += ls + gap
  }
  ctx.fillStyle = INK; ctx.font = '700 34px Poppins, sans-serif'
  ctx.fillText(text, tx, y + h / 2 + 1)
  ctx.textBaseline = 'alphabetic'
  return w
}

export async function drawYearPoster({ recap, t, lang }) {
  try {
    await Promise.all(['700 120px Poppins', '800 120px Poppins', '700 48px Poppins', '800 44px Poppins', '600 40px Inter', '400 40px Inter'].map((f) => document.fonts.load(f)))
    await document.fonts.ready
  } catch { /* system fonts then */ }
  const s = yearPosterStats(recap)
  const tiles = yearCardTiles(recap, 1)
  const badgeCount = recap?.badges?.length || 0
  // Both images are awaited before any drawing; a null (failed load) is drawn around, never fatal.
  const [dib, wordmark] = await Promise.all([
    loadImage('/dib/cheer-light.svg'),
    svgImage(wordmarkSvg(null, INK)).catch(() => null),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H)
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'

  // The cream card: a solid coral bottom edge, the cream fill, the coral border.
  const cardX = 56, cardY = 150, cardW = W - 112, cardH = 1020, R = 56, B = 12
  roundRect(ctx, cardX, cardY + 22, cardW, cardH, R); ctx.fillStyle = EDGE; ctx.fill()
  roundRect(ctx, cardX, cardY, cardW, cardH, R); ctx.fillStyle = CREAM; ctx.fill()
  ctx.lineWidth = B; ctx.strokeStyle = CORAL
  roundRect(ctx, cardX + B / 2, cardY + B / 2, cardW - B, cardH - B, R - B / 2); ctx.stroke()

  const inX = cardX + 70
  const inW = cardW - 140

  // Top row: Dib cheering (light pose), then the wordmark on cream and the title.
  const topY = cardY + 72
  const dibSize = 210
  if (dib) ctx.drawImage(dib, inX, topY, dibSize, dibSize)
  const headX = inX + dibSize + 36
  const wmW = 230, wmH = Math.round(wmW * WM_RATIO)
  if (wordmark) ctx.drawImage(wordmark, headX, topY + 44, wmW, wmH)
  ctx.fillStyle = INK; ctx.font = '700 40px Poppins, sans-serif'
  ctx.fillText(posterTitle(t('yr_share_title', { year: s.year })), headX, topY + 44 + wmH + 60)

  // The NIM saved (ink) with the unit in coral, left aligned.
  let y = topY + dibSize + 150
  const num = fmtNim(s.saved, lang)
  fitText(ctx, `${num} NIM`, { weight: 800, size: 120, family: 'Poppins, sans-serif', maxWidth: inW })
  ctx.fillStyle = INK; ctx.fillText(num, inX, y) // fitText leaves the fitted amount font set
  const nw = ctx.measureText(num).width
  ctx.fillStyle = CORAL; ctx.font = '700 56px Poppins, sans-serif'
  ctx.fillText(' NIM', inX + nw, y)

  // "saved toward real gift cards".
  y += 70
  ctx.fillStyle = INK_SOFT; ctx.font = '400 40px Inter, sans-serif'
  ctx.fillText(t('yr_share_saved'), inX, y)

  // The chips that apply (no chip for a zero), wrapping within the card.
  const chips = []
  if (s.cardCount > 0) chips.push({ logo: tiles[0]?.logo || null, text: `${s.cardCount} ${t(s.cardCount === 1 ? 'yr_card_one' : 'yr_card_other')}` })
  if (s.runWeeks > 0) chips.push({ text: `${s.runWeeks} ${t(s.runWeeks === 1 ? 'yr_run_one' : 'yr_run_other')}` })
  if (badgeCount > 0) chips.push({ text: t(badgeCount === 1 ? 'yr_chip_badges_one' : 'yr_chip_badges', { n: badgeCount }) })
  y += 56
  const chipH = 72
  let cx = inX
  for (const chip of chips) {
    const w = await drawChip(ctx, { x: cx, y, h: chipH, text: chip.text, logo: chip.logo })
    cx += w + 16
    if (cx > inX + inW - 120) { cx = inX; y += chipH + 16 }
  }

  // The tagline in coral at the foot of the card.
  ctx.fillStyle = CORAL; ctx.font = '800 40px Poppins, sans-serif'
  fitText(ctx, t('tagline'), { weight: 800, size: 40, family: 'Poppins, sans-serif', maxWidth: inW })
  ctx.fillStyle = CORAL
  ctx.fillText(t('tagline'), inX, cardY + cardH - 70)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Poster failed'))), 'image/png'))
}

export const yearShareText = (year, t) => `${t('yr_share_title', { year })}\n${SITE}`

// The same share path as the month image (system share sheet with the file, else save + the X page). The post text is
// the title and the one-tap link, no numbers. Returns 'shared' | 'cancelled' | 'fallback' | 'failed'.
export async function shareYear({ recap, t, lang, toast }) {
  try {
    const text = yearShareText(recap.year, t)
    const copied = copyText(text)
    const filename = `dibs-year-${recap.year}.png`
    if (canShareFiles()) {
      const blob = await drawYearPoster({ recap, t, lang })
      const file = new File([blob], filename, { type: 'image/png' })
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text }); return 'shared' } catch (e) { if (e?.name === 'AbortError') return 'cancelled' }
      }
    }
    await copied
    try { download(await drawYearPoster({ recap, t, lang }), filename) } catch { /* the text is still copied */ }
    try { window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, '_blank', 'noopener') } catch { /* blocked */ }
    toast?.(t('share_badge_saved'))
    return 'fallback'
  } catch {
    return 'failed'
  }
}

// The same share path as the month image (system share sheet with the file, else save + the X page), then the same
// confirm step. The post text carries no number. A confirmed share counts toward Spread the word, with no XP of its own.
export async function shareRewards({ earned, since, pool, points, t, lang, toast }) {
  try {
    const text = rewardsShareText(t)
    const copied = copyText(text)
    const filename = 'dibs-rewards.png'
    if (canShareFiles()) {
      const blob = await drawRewardsPoster({ earned, since, pool, points, t, lang })
      const file = new File([blob], filename, { type: 'image/png' })
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text }); return 'shared' } catch (e) { if (e?.name === 'AbortError') return 'cancelled' }
      }
    }
    await copied
    try { download(await drawRewardsPoster({ earned, since, pool, points, t, lang }), filename) } catch { /* the text is still copied */ }
    try { window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, '_blank', 'noopener') } catch { /* blocked */ }
    toast?.(t('share_badge_saved'))
    return 'fallback'
  } catch {
    return 'failed'
  }
}
