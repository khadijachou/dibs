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
const wordmarkSvg = (mono) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${WORDMARK.viewBox}">`
  + WORDMARK.groups.map((g) => `<path transform="${g.transform}" fill="${mono || (g.role === 'ibs' ? CREAM : CORAL)}" d="${g.d}"/>`).join('')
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
export async function drawMonthPoster({ stats, monthLabel, logos = [], t, lang }) { // eslint-disable-line no-unused-vars
  try {
    await Promise.all(['700 84px Poppins', '600 64px Poppins', '600 40px Inter', '400 34px Inter'].map((f) => document.fonts.load(f)))
    await document.fonts.ready
  } catch { /* system fonts then */ }
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#1B1920'
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W / 2, 360, 0, W / 2, 360, 620)
  glow.addColorStop(0, 'rgba(232,72,42,.20)')
  glow.addColorStop(1, 'rgba(232,72,42,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  // Wordmark at the top.
  const wmW = Math.round(70 * 360 / 139)
  const wmH = Math.round(wmW * WM_RATIO)
  ctx.drawImage(await svgImage(wordmarkSvg()), (W - wmW) / 2, 96, wmW, wmH)

  // Month and year, then the heading.
  ctx.fillStyle = SMALL
  ctx.font = '600 38px Inter, sans-serif'
  ctx.fillText(monthLabel, W / 2, 248)
  ctx.fillStyle = CREAM
  ctx.font = '700 72px Poppins, sans-serif'
  ctx.fillText(posterTitle(t('img_title')), W / 2, 340)

  // NIM saved this month.
  ctx.fillStyle = BUTTER
  ctx.font = '700 92px Poppins, sans-serif'
  const saved = t('img_saved', { n: new Intl.NumberFormat(lang, { maximumFractionDigits: 0 }).format(Math.floor(stats.nim)).replace(/ /g, ' ') })
  fitText(ctx, saved, { weight: 700, size: 92, family: 'Poppins, sans-serif', maxWidth: 940 })
  ctx.fillText(saved, W / 2, 450)

  // The 8 weekly bars, the current week in butter.
  const bx = 160
  const bw = W - bx * 2
  const gap = 18
  const barW = (bw - gap * 7) / 8
  const base = 700
  const maxH = 180
  const max = Math.max(1, ...stats.weekly)
  stats.weekly.forEach((n, i) => {
    const h = n > 0 ? Math.max(14, Math.round((n / max) * maxH)) : 6
    const x = bx + i * (barW + gap)
    ctx.fillStyle = n === 0 ? '#3a3744' : i === 7 ? BUTTER : CORAL
    ctx.beginPath()
    ctx.roundRect(x, base - h, barW, h, 10)
    ctx.fill()
  })

  // Three numbers.
  ctx.fillStyle = CREAM
  ctx.font = '600 44px Poppins, sans-serif'
  ctx.fillText(t('img_weeks', { n: stats.weeksSaved }), W / 2, base + 110)
  ctx.fillStyle = SECONDARY
  ctx.font = '400 38px Inter, sans-serif'
  ctx.fillText(`${stats.goalsCount} ${t('img_goals')}   ·   ${stats.at100} ${t('img_100')}`, W / 2, base + 168)

  // The logos of the goals saved this month.
  if (logos.length) {
    const tiles = logos.slice(0, 6)
    const size = 92
    const lgap = 22
    const total = tiles.length * size + (tiles.length - 1) * lgap
    let x = (W - total) / 2
    const y = base + 240
    for (const g of tiles) {
      const img = g.logo ? await loadImage(g.logo) : null
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x, y, size, size, 20)
      ctx.clip()
      if (img) {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(x, y, size, size)
        ctx.drawImage(img, x + 10, y + 10, size - 20, size - 20)
      } else {
        ctx.fillStyle = g.bg || '#35323f'
        ctx.fillRect(x, y, size, size)
        ctx.fillStyle = g.fg || '#ffffff'
        ctx.font = '700 46px Poppins, sans-serif'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(g.letter || '?').toUpperCase(), x + size / 2, y + size / 2 + 2)
        ctx.textBaseline = 'alphabetic'
      }
      ctx.restore()
      x += size + lgap
    }
  }

  drawTagline(ctx, t)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Poster failed'))), 'image/png'))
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

function canShareFiles() {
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
// "Your year with Dibs" (v1.11.1 part 4b): a 1080 x 1350 image. Coral top half (cream wordmark, the title and the NIM
// saved), ink bottom half (the bought cards as small gift cards over the edge, three stats, the tagline in butter). Only
// numbers, logos and the wordmark: the data is yearPosterStats + yearCardTiles (brandKey, colours and logo paths), never
// a name, an address or a code.
const INK = '#1B1920'

// One small gift card: a brand-gradient rounded rect with a white logo plate (the PNG, or the brand letter), rotated.
async function drawGiftCard(ctx, { x, y, w, h, tile, rot }) {
  ctx.save()
  ctx.translate(x + w / 2, y + h / 2)
  ctx.rotate(rot)
  ctx.shadowColor = 'rgba(0,0,0,.33)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12
  const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2)
  grad.addColorStop(0, tile.from); grad.addColorStop(1, tile.to)
  ctx.fillStyle = grad
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 20); ctx.fill()
  ctx.shadowColor = 'transparent'
  // The logo plate.
  const ps = Math.round(w * 0.52)
  const img = tile.logo ? await loadImage(tile.logo) : null
  ctx.fillStyle = '#ffffff'
  ctx.beginPath(); ctx.roundRect(-ps / 2, -ps / 2, ps, ps, 16); ctx.fill()
  if (img) {
    ctx.save(); ctx.beginPath(); ctx.roundRect(-ps / 2, -ps / 2, ps, ps, 16); ctx.clip()
    ctx.drawImage(img, -ps / 2 + 10, -ps / 2 + 10, ps - 20, ps - 20); ctx.restore()
  } else {
    ctx.fillStyle = tile.from
    ctx.font = '700 46px Poppins, sans-serif'; ctx.textBaseline = 'middle'
    ctx.fillText(tile.letter, 0, 2); ctx.textBaseline = 'alphabetic'
  }
  ctx.restore()
}

export async function drawYearPoster({ recap, t, lang }) {
  try {
    await Promise.all(['700 96px Poppins', '700 120px Poppins', '600 44px Poppins', '600 40px Inter', '400 36px Inter'].map((f) => document.fonts.load(f)))
    await document.fonts.ready
  } catch { /* system fonts then */ }
  const s = yearPosterStats(recap)
  const cards = yearCardTiles(recap, 5)
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  const SPLIT = 648
  ctx.fillStyle = CORAL; ctx.fillRect(0, 0, W, SPLIT)
  ctx.fillStyle = INK; ctx.fillRect(0, SPLIT, W, H - SPLIT)
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'

  // Cream wordmark at the top (one colour, the existing asset).
  const wmW = Math.round(72 * 360 / 139), wmH = Math.round(wmW * WM_RATIO)
  ctx.drawImage(await svgImage(wordmarkSvg(CREAM)), (W - wmW) / 2, 104, wmW, wmH)

  // Title and the NIM saved.
  ctx.fillStyle = CREAM
  const title = posterTitle(t('yr_share_title', { year: s.year }))
  fitText(ctx, title, { weight: 700, size: 60, family: 'Poppins, sans-serif', maxWidth: 940 })
  ctx.fillText(title, W / 2, 300)
  const savedText = `${fmtNim(s.saved, lang)} NIM`
  fitText(ctx, savedText, { weight: 700, size: 120, family: 'Poppins, sans-serif', maxWidth: 940 })
  ctx.fillText(savedText, W / 2, 430)
  ctx.font = '600 40px Inter, sans-serif'; ctx.fillStyle = 'rgba(255,246,236,.92)'
  ctx.fillText(t('yr_share_saved'), W / 2, 492)

  // The bought cards as small gift cards over the edge between halves (centred fan). Nothing when there are none.
  if (cards.length) {
    const cw = 190, ch = 240
    const step = Math.min(150, Math.round((W - cw - 120) / Math.max(1, cards.length - 1)))
    const spread = (cards.length - 1) * step
    const cx = (W - cw) / 2 - spread / 2
    const mid = (cards.length - 1) / 2
    for (let i = 0; i < cards.length; i++) {
      const off = i - mid
      await drawGiftCard(ctx, { x: cx + i * step, y: SPLIT - ch / 2 + Math.abs(off) * 14, w: cw, h: ch, tile: cards[i], rot: off * 0.1 })
    }
  }

  // Three stats in the ink half: cards got, weeks in a row, and the pool total (mint) when known.
  let y = SPLIT + 236
  const stat = (num, numColor, label) => {
    ctx.font = '700 60px Poppins, sans-serif'; ctx.fillStyle = numColor
    const nw = ctx.measureText(num).width
    ctx.font = '400 40px Inter, sans-serif'
    const lw = ctx.measureText(` ${label}`).width
    const x0 = (W - (nw + lw)) / 2
    ctx.textAlign = 'left'
    ctx.font = '700 60px Poppins, sans-serif'; ctx.fillStyle = numColor
    ctx.fillText(num, x0, y)
    ctx.font = '400 40px Inter, sans-serif'; ctx.fillStyle = SECONDARY
    ctx.fillText(` ${label}`, x0 + nw, y)
    ctx.textAlign = 'center'
    y += 92
  }
  stat(String(s.cardCount), BUTTER, t(s.cardCount === 1 ? 'yr_card_one' : 'yr_card_other'))
  stat(String(s.runWeeks), BUTTER, t(s.runWeeks === 1 ? 'yr_run_one' : 'yr_run_other'))
  if (s.pool != null) stat(`+${fmtNim(s.pool, lang)} NIM`, MINT, t('yr_pool').toLowerCase())

  // The tagline in butter at the foot.
  ctx.fillStyle = BUTTER; ctx.font = '600 36px Poppins, sans-serif'
  fitText(ctx, t('tagline'), { weight: 600, size: 36, family: 'Poppins, sans-serif', maxWidth: 960 })
  ctx.fillStyle = BUTTER
  ctx.fillText(t('tagline'), W / 2, H - 74)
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
