// Two small HTML pages served by the server: /stats (public, "Dibs in numbers") and /admin (needs ADMIN_KEY).
// No framework, Dibs dark colours. Both only read the JSON endpoints; nothing here touches storage.
import { deltaText, funnelPct, medianDaysText, pctParts, retentionCell } from './adminView.js'

// The admin page's low-data helpers are defined once in adminView.js (and unit-tested there). Their source is injected
// into the page script with Function.toString, so the browser runs the exact same code. The helpers are self-contained
// (parameters and built-ins only), so toString gives a complete, callable definition.
const ADMIN_HELPERS = [deltaText, pctParts, funnelPct, retentionCell, medianDaysText].map((f) => f.toString()).join('\n')

const HEAD = (title) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#15141a" />
<title>${title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@600;700&family=Inter:wght@400;500;600&display=swap" />
<style>
:root { --ground: #15141a; --card: #201e28; --line: #2b2834; --cream: #fff6ec; --muted: #9b97a6; --coral: #e8482a; --mint: #2bc48f; --butter: #ffc94d; --red: #ff8a7a; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--ground); color: var(--cream); font: 400 15px/1.5 Inter, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
main { max-width: 560px; margin: 0 auto; padding: 28px 16px 40px; display: flex; flex-direction: column; gap: 14px; }
h1, h2, .n { font-family: Poppins, Inter, sans-serif; }
h1 { margin: 0; font-weight: 700; font-size: 28px; letter-spacing: -.01em; }
.muted { color: var(--muted); }
.card { background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 16px; }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--mint); box-shadow: 0 0 0 4px rgba(43,196,143,.15); margin-right: 8px; vertical-align: 1px; }
</style>
</head>`

// The Dibs wordmark, copied as is from app/public/dibs-logo/dibs-wordmark-on-dark.svg (coral "d", cream "ibs").
// Inline, not loaded from the app, so this page never depends on the app being up.
const WORDMARK = '<svg xmlns="http://www.w3.org/2000/svg" class="wordmark" viewBox="0 0 360 139" role="img" aria-label="Dibs"><title>Dibs</title><g fill="#E8482A" transform="translate(0 11) scale(0.510417)"><path fill-rule="evenodd" d="M0 153.5a96 96 0 1 0 192 0a96 96 0 1 0-192 0ZM57.5 153a38.5 38.5 0 1 0 77 0a38.5 38.5 0 1 0-77 0Z" /><polygon points="135,0 163.5,28.5 192,0 192,246 135,246" /></g><path fill="#FFF6EC" d="M117 16.43Q117 9.64 121.84 5.14Q126.68 0.64 134.32 0.64Q141.79 0.64 146.63 5.14Q151.47 9.64 151.47 16.43Q151.47 23.05 146.63 27.55Q141.79 32.05 134.32 32.05Q126.68 32.05 121.84 27.55Q117 23.05 117 16.43ZM148.75 41.9V136.64H119.72V41.9ZM226 40.54Q237.72 40.54 247.23 46.49Q256.73 52.43 262.25 63.46Q267.77 74.5 267.77 89.1Q267.77 103.7 262.25 114.82Q256.73 125.95 247.23 131.97Q237.72 138 226 138Q215.99 138 208.51 134.01Q201.04 130.02 196.8 123.4V136.64H167.77V11H196.8V55.31Q200.87 48.69 208.51 44.62Q216.16 40.54 226 40.54ZM217.34 65.84Q208.68 65.84 202.66 72.12Q196.63 78.41 196.63 89.27Q196.63 100.14 202.66 106.42Q208.68 112.7 217.34 112.7Q226 112.7 232.11 106.33Q238.23 99.97 238.23 89.1Q238.23 78.24 232.2 72.04Q226.17 65.84 217.34 65.84ZM275.92 105.57H304.61Q305.12 110.49 309.2 113.55Q313.27 116.61 319.22 116.61Q324.65 116.61 327.62 114.48Q330.59 112.36 330.59 108.97Q330.59 104.89 326.35 102.94Q322.1 100.99 312.59 98.61Q302.41 96.23 295.61 93.6Q288.82 90.97 283.9 85.28Q278.98 79.59 278.98 69.92Q278.98 61.77 283.48 55.06Q287.97 48.35 296.72 44.45Q305.46 40.54 317.52 40.54Q335.34 40.54 345.62 49.37Q355.89 58.2 357.42 72.8H330.59Q329.91 67.88 326.26 64.99Q322.61 62.11 316.67 62.11Q311.57 62.11 308.86 64.06Q306.14 66.01 306.14 69.41Q306.14 73.48 310.47 75.52Q314.8 77.56 323.97 79.59Q334.5 82.31 341.12 84.94Q347.74 87.57 352.75 93.43Q357.76 99.29 357.93 109.14Q357.93 117.46 353.26 123.99Q348.59 130.53 339.84 134.26Q331.1 138 319.55 138Q307.16 138 297.48 133.76Q287.8 129.51 282.2 122.13Q276.6 114.74 275.92 105.57Z"/></svg>'

// Public page: every value from /api/stats is written with textContent (or a numeric style width), never as HTML.
// Its styles live here only, so the admin page (which shares HEAD) is unchanged.
export const statsPage = `${HEAD('Dibs in numbers')}
<style>
.st { --s-mint: #15896A; --s-coral: #E8482A; --s-butter: #FFC94D; --s-cream: #FFF6EC; --s-dark: #1B1920; gap: 12px; }
.st [hidden] { display: none !important; }
.st .brand { display: flex; align-items: center; }
.st .brand .wordmark { height: 32px; width: auto; display: block; }
.st h1 { font-weight: 600; font-size: 26px; line-height: 1.2; margin: 6px 0 0; }
.st .lede { margin: -6px 0 4px; font-size: 14px; color: var(--muted); }
.st .hero { position: relative; overflow: hidden; border-radius: 20px; border: 1px solid rgba(232, 72, 42, .35); padding: 20px 18px 18px;
  background: radial-gradient(220px 160px at 100% 0%, rgba(232, 72, 42, .22), rgba(232, 72, 42, 0) 70%), linear-gradient(160deg, #2a1c1f, var(--s-dark)); }
.st .hero .label { font-size: 12px; font-weight: 500; color: #d9cfd3; }
.st .hero .big { font-family: Poppins, Inter, sans-serif; font-weight: 600; font-size: 40px; line-height: 1.1; margin: 6px 0 0; color: var(--s-cream); overflow-wrap: anywhere; }
.st .hero .big small { font-family: Inter, system-ui, sans-serif; font-size: 15px; font-weight: 600; color: var(--s-coral); margin-left: 8px; }
.st .hero hr { border: 0; border-top: 1px solid rgba(255, 246, 236, .1); margin: 16px 0 14px; }
.st .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.st .pair .v { font-family: Poppins, Inter, sans-serif; font-weight: 600; font-size: 16px; color: var(--s-cream); overflow-wrap: anywhere; }
.st .pair .c { font-size: 12px; color: var(--muted); }
.st .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.st .tile { --t: var(--s-cream); --t-bg: rgba(255, 246, 236, .14); background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 14px; min-width: 0; display: flex; flex-direction: column; }
.st .tile.coral { --t: var(--s-coral); --t-bg: rgba(232, 72, 42, .16); }
.st .tile.mint { --t: var(--s-mint); --t-bg: rgba(21, 137, 106, .16); }
.st .tile.butter { --t: var(--s-butter); --t-bg: rgba(255, 201, 77, .15); }
.st .ico { width: 28px; height: 28px; border-radius: 9px; display: grid; place-items: center; background: var(--t-bg); color: var(--t); margin-bottom: 10px; }
.st .ico svg { width: 16px; height: 16px; }
.st .tile .k { font-size: 12px; color: var(--muted); }
.st .tile .n { font-family: Poppins, Inter, sans-serif; font-weight: 600; font-size: 26px; line-height: 1.25; margin: 2px 0; color: var(--s-cream); overflow-wrap: anywhere; }
.st .tile .s { font-size: 12.5px; color: var(--muted); line-height: 1.4; }
.st .tile.nodata .n { font-size: 17px; line-height: 1.4; margin: 6px 0 4px; color: var(--muted); }
.st .bar { height: 5px; border-radius: 999px; background: rgba(255, 246, 236, .08); margin-top: auto; overflow: hidden; }
.st .tile .s + .bar { margin-top: 10px; }
.st .bar i { display: block; height: 100%; width: 0; border-radius: 999px; background: var(--t); transition: width .6s ease; }
.st .live { display: flex; align-items: center; gap: 10px; font-size: 13px; color: var(--muted); margin: 2px 2px 0; }
.st .live-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--s-mint); animation: st-live 2.4s ease-out infinite; }
@keyframes st-live { 0% { box-shadow: 0 0 0 0 rgba(21, 137, 106, .55); } 70% { box-shadow: 0 0 0 8px rgba(21, 137, 106, 0); } 100% { box-shadow: 0 0 0 0 rgba(21, 137, 106, 0); } }
@media (prefers-reduced-motion: reduce) { .st .live-dot { animation: none; box-shadow: 0 0 0 4px rgba(21, 137, 106, .2); } .st .bar i { transition: none; } }
.st .err { color: var(--red); font-size: 14px; margin: 2px; }
.st .note { display: flex; gap: 12px; align-items: flex-start; border-radius: 16px; }
.st .note .ico { --t: var(--s-mint); --t-bg: rgba(21, 137, 106, .16); flex: none; margin: 0; }
.st .note p { margin: 0; font-size: 13px; color: var(--muted); line-height: 1.55; }
@media (max-width: 340px) { .st .grid { grid-template-columns: 1fr; } }
</style>
<body>
<main class="st">
  <div class="brand">${WORDMARK}</div>
  <h1>Dibs in numbers</h1>
  <p class="lede">Live numbers from the people who save with Dibs.</p>
  <section class="card hero">
    <div class="label">NIM deposited through Dibs</div>
    <div class="big"><span id="nim">-</span><small>NIM</small></div>
    <hr />
    <div class="pair">
      <div><div class="v" id="staked">-</div><div class="c">staked right now</div></div>
      <div><div class="v" id="since">-</div><div class="c">counting since</div></div>
    </div>
  </section>
  <section class="grid">
    <div class="tile">
      <span class="ico" aria-hidden="true"><svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'/><circle cx='9' cy='7' r='4'/><path d='M22 21v-2a4 4 0 0 0-3-3.87'/><path d='M16 3.13a4 4 0 0 1 0 7.75'/></svg></span>
      <div class="k">People</div><div class="n" id="people">-</div><div class="s">phones that shared stats</div>
    </div>
    <div class="tile coral">
      <span class="ico" aria-hidden="true"><svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><ellipse cx='12' cy='6' rx='8' ry='3'/><path d='M4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6'/><path d='M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6'/></svg></span>
      <div class="k">Savers</div><div class="n" id="savers">-</div><div class="s" id="saversSub">-</div>
      <div class="bar" aria-hidden="true"><i id="saversBar"></i></div>
    </div>
    <div class="tile">
      <span class="ico" aria-hidden="true"><svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='9'/><circle cx='12' cy='12' r='5'/><circle cx='12' cy='12' r='1'/></svg></span>
      <div class="k">Goals created</div><div class="n" id="created">-</div><div class="s" id="createdSub">-</div>
      <div class="bar" aria-hidden="true"><i id="createdBar"></i></div>
    </div>
    <div class="tile mint">
      <span class="ico" aria-hidden="true"><svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='9'/><path d='m8 12.5 2.8 2.8L16 9.5'/></svg></span>
      <div class="k">Goals reached</div><div class="n" id="reached">-</div><div class="s" id="reachedSub">-</div>
      <div class="bar" aria-hidden="true"><i id="reachedBar"></i></div>
    </div>
    <div class="tile butter">
      <span class="ico" aria-hidden="true"><svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><rect x='2.5' y='5' width='19' height='14' rx='2.5'/><path d='M2.5 10h19'/><path d='M6.5 15h4'/></svg></span>
      <div class="k">Cards bought</div><div class="n" id="cards">-</div><div class="s" id="cardsSub">-</div>
    </div>
    <div class="tile mint" id="earnedTile">
      <span class="ico" aria-hidden="true"><svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M3 17l6-6 4 4 8-8'/><path d='M14 7h7v7'/></svg></span>
      <div class="k">Earned from staking</div><div class="n" id="earned">-</div><div class="s" id="earnedSub">-</div>
    </div>
  </section>
  <p class="live" id="live" hidden><span class="live-dot" aria-hidden="true"></span><span>Live</span></p>
  <p class="err" id="err" role="status" hidden>The numbers could not be loaded. Try again in a moment.</p>
  <section class="card note">
    <span class="ico" aria-hidden="true"><svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'/><path d='m9 12 2 2 4-4'/></svg></span>
    <p>Only phones that tapped Share stats are counted, anonymously: never a name, an email or a gift card code. A deposit counts once it is found on the Nimiq blockchain. NIM withdrawn and deposited again counts each time.</p>
  </section>
</main>
<script>
// Numbers only: a missing or non-numeric field shows "-".
const isNum = (v) => typeof v === 'number' && isFinite(v)
const fmt = (v) => isNum(v) ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : '-'
// Share of a base, 0 when the base is 0 or missing.
const pct = (part, base) => isNum(part) && isNum(base) && base > 0 ? Math.round(part / base * 100) : 0
// NIM earned, same rules as the app (app/src/lib/format.js fmtEarned): 10 and up whole, under 10 two decimals,
// under 0.01 "< 0.01". Always rounded down.
function fmtEarned(v) {
  if (!isNum(v)) return '-'
  if (v <= 0) return '0'
  if (v < 0.01) return '< 0.01'
  if (v < 10) return '+' + (Math.floor(v * 100 + 1e-9) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return '+' + Math.floor(v).toLocaleString('en-US')
}
function day(s) {
  const d = new Date(s)
  return s && !isNaN(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-'
}
const $ = (id) => document.getElementById(id)
const put = (id, text) => { $(id).textContent = text }
const bar = (id, p) => { $(id).style.width = Math.max(0, Math.min(100, p)) + '%' }
async function load() {
  try {
    const r = await fetch('/api/stats', { cache: 'no-store' })
    if (!r.ok) throw new Error('status ' + r.status)
    const d = await r.json()
    if (!d || typeof d !== 'object') throw new Error('bad body')
    put('nim', fmt(d.nimAddedVerified))
    put('staked', isNum(d.nimStakedNow) ? fmt(d.nimStakedNow) + ' NIM' : '-')
    put('since', day(d.since))
    put('people', fmt(d.people))
    put('savers', fmt(d.savers))
    const sp = pct(d.savers, d.people)
    put('saversSub', sp + '% of people saved')
    bar('saversBar', sp)
    put('created', fmt(d.goalsCreated))
    put('createdSub', fmt(d.goalsActive) + ' active right now')
    bar('createdBar', pct(d.goalsActive, d.goalsCreated))
    put('reached', fmt(d.goalsReached))
    const rp = pct(d.goalsReached, d.goalsCreated)
    put('reachedSub', rp + '% of goals at 100%')
    bar('reachedBar', rp)
    put('cards', fmt(d.cardsBought))
    put('cardsSub', 'about ' + fmt(d.cardsUsd) + ' USD in total')
    const noEarned = d.nimEarned == null
    $('earnedTile').classList.toggle('nodata', noEarned)
    put('earned', noEarned ? 'Not enough data yet' : (isNum(d.nimEarned) ? fmtEarned(d.nimEarned) + ' NIM' : '-'))
    put('earnedSub', noEarned ? 'shown once phones report it' : 'staking rewards so far')
    $('live').hidden = false
    $('err').hidden = true
  } catch {
    $('live').hidden = true
    $('err').hidden = false
  }
}
load()
setInterval(load, 60000)
</script>
</body>
</html>`

// The admin stats dashboard. Full width, dark by default (light with prefers-color-scheme: light, or ?theme=light/dark
// to force one for screenshots). Own head and styles; HEAD and /stats are untouched. Every value from the endpoint is
// written with textContent or a numeric style value; charts are built with createElementNS. The script never uses
// innerHTML, insertAdjacentHTML or document.write, so no server value is ever parsed as HTML. The admin key lives only
// in the password field and sessionStorage; it is never written into the page source.
export const adminPage = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="robots" content="noindex" />
<meta name="theme-color" content="#15141a" />
<title>Dibs stats</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@600;700&family=Inter:wght@400;500;600&display=swap" />
<style>
:root { --ground:#15141a; --card:#201e28; --card2:#27242f; --line:#2b2834; --cream:#fff6ec; --ink:#fff6ec; --muted:#9b97a6; --coral:#e8482a; --mint:#2bc48f; --mint2:#15896A; --butter:#ffc94d; --red:#ff8a7a; --bar:#3a3644; --heat:43,196,143; }
.light-vars { --ground:#FFF6EC; --card:#ffffff; --card2:#fbf3ea; --line:#eadfd2; --cream:#23212B; --ink:#23212B; --muted:#6f6a78; --coral:#e8482a; --mint:#15896A; --mint2:#15896A; --butter:#b58410; --red:#c43d2b; --bar:#eadfd2; --heat:21,137,106; }
@media (prefers-color-scheme: light) { :root:not(.dark):not(.light) { --ground:#FFF6EC; --card:#ffffff; --card2:#fbf3ea; --line:#eadfd2; --cream:#23212B; --ink:#23212B; --muted:#6f6a78; --mint:#15896A; --mint2:#15896A; --butter:#b58410; --red:#c43d2b; --bar:#eadfd2; --heat:21,137,106; } }
:root.light { --ground:#FFF6EC; --card:#ffffff; --card2:#fbf3ea; --line:#eadfd2; --cream:#23212B; --ink:#23212B; --muted:#6f6a78; --mint:#15896A; --mint2:#15896A; --butter:#b58410; --red:#c43d2b; --bar:#eadfd2; --heat:21,137,106; }
* { box-sizing: border-box; }
body { margin:0; background:var(--ground); color:var(--cream); font:400 14px/1.45 Inter,system-ui,sans-serif; -webkit-font-smoothing:antialiased; }
main { padding:20px 24px 40px; display:flex; flex-direction:column; gap:16px; }
h1,h2,.n { font-family:Poppins,Inter,sans-serif; }
.muted { color:var(--muted); }
.card { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:16px; }
.keybar { display:flex; gap:8px; padding:16px 24px 0; max-width:420px; }
.keybar input { flex:1; min-width:0; height:40px; border-radius:11px; border:1px solid var(--line); background:var(--card); color:var(--cream); padding:0 12px; font:inherit; }
.keybar button { height:40px; border:0; border-radius:11px; padding:0 16px; background:var(--coral); color:#fff; font:600 14px Inter,sans-serif; cursor:pointer; }
.msg { padding:8px 24px 0; margin:0; font-size:13px; }
.msg.err { color:var(--red); }
/* header */
.top { display:flex; align-items:center; gap:14px; flex-wrap:wrap; }
.top .wm { height:26px; width:auto; display:block; }
.top h1 { margin:0; font-size:22px; font-weight:600; }
.seg { display:inline-flex; background:var(--card); border:1px solid var(--line); border-radius:12px; padding:3px; }
.seg b { padding:6px 14px; border-radius:9px; font:600 13px Inter; color:var(--muted); cursor:pointer; }
.seg b.on { background:var(--coral); color:#fff; }
.range { display:inline-flex; align-items:center; gap:8px; height:36px; padding:0 12px; border-radius:12px; border:1px solid var(--line); background:var(--card); color:var(--cream); font-weight:500; font-size:13px; }
.sp { flex:1; }
.upd { font-size:12.5px; color:var(--muted); }
.dot { display:inline-block; width:8px; height:8px; border-radius:50%; background:var(--mint); margin-right:6px; }
/* source chips */
.src { display:inline-flex; align-items:center; gap:4px; font:600 10.5px/1 Inter; letter-spacing:.02em; padding:3px 6px; border-radius:6px; text-transform:uppercase; white-space:nowrap; }
.src.ex { color:var(--mint); background:rgba(var(--heat),.14); }
.src.op { color:var(--butter); border:1px dashed currentColor; padding:2px 5px; }
.legend { display:flex; gap:18px; flex-wrap:wrap; font-size:12.5px; color:var(--muted); align-items:center; }
.legend span.l { display:inline-flex; align-items:center; gap:6px; }
/* hero + kpis */
.row1 { display:grid; grid-template-columns: minmax(320px, 1.3fr) 3fr; gap:16px; }
.hero { border-radius:16px; padding:18px; border:1px solid rgba(232,72,42,.35); background:radial-gradient(260px 180px at 100% 0%, rgba(232,72,42,.22), transparent 70%), linear-gradient(160deg,#2a1c1f,#1B1920); color:#fff6ec; display:flex; flex-direction:column; gap:6px; }
.light .hero, :root:not(.dark):not(.light) .hero { }
@media (prefers-color-scheme: light) { :root:not(.dark):not(.light) .hero { background:radial-gradient(260px 180px at 100% 0%, rgba(232,72,42,.14), transparent 70%), linear-gradient(160deg,#fff,#fff1e6); color:#23212B; } }
:root.light .hero { background:radial-gradient(260px 180px at 100% 0%, rgba(232,72,42,.14), transparent 70%), linear-gradient(160deg,#fff,#fff1e6); color:#23212B; }
.hero .lab { font-size:12.5px; font-weight:500; opacity:.8; display:flex; gap:8px; align-items:center; }
.hero .big { font:600 48px/1 Poppins; margin-top:4px; }
.hero .big small { font:600 14px Inter; color:var(--mint); margin-left:8px; }
.hero .big small.dn { color:var(--muted); }
.hero .sub { font-size:12.5px; opacity:.75; }
.hero svg { margin-top:auto; }
.kpis { display:grid; grid-template-columns:repeat(5,1fr); gap:12px; }
.k { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:12px 13px; display:flex; flex-direction:column; gap:4px; min-width:0; }
.k .h { display:flex; justify-content:space-between; gap:6px; align-items:center; font-size:12px; color:var(--muted); font-weight:500; }
.k .v { font:600 24px/1.15 Poppins; }
.k .v small { font:500 12px Inter; color:var(--muted); margin-left:4px; }
.k .d { font-size:12px; font-weight:600; }
.up { color:var(--mint); } .dn { color:var(--muted); } .flat { color:var(--muted); }
.k .d.low, .k .d.flat, .k .d.dn { color:var(--muted); font-weight:500; }
/* groups */
.groups { display:grid; grid-template-columns:repeat(3,1fr); gap:16px; }
.g h2 { margin:0; font-size:15px; font-weight:600; display:flex; align-items:center; gap:8px; }
.g .gh { display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; }
.g .key { display:flex; gap:12px; font-size:11.5px; color:var(--muted); margin:2px 0 6px; }
.g .key i { display:inline-block; width:10px; height:10px; border-radius:3px; margin-right:5px; vertical-align:-1px; }
.g .foot { font-size:11.5px; color:var(--muted); margin-top:6px; }
.chart { display:block; }
.chart text { fill:var(--muted); font:500 10.5px Inter; }
/* funnel + retention */
.row3 { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
.fun { display:flex; flex-direction:column; gap:9px; margin-top:8px; }
.fr { display:grid; grid-template-columns:130px 1fr 92px; align-items:center; gap:10px; font-size:13px; }
.fr .bar { height:22px; border-radius:7px; background:var(--bar); overflow:hidden; }
.fr .bar i { display:block; height:100%; background:var(--coral); border-radius:7px; }
.fr .num { text-align:right; font-variant-numeric:tabular-nums; }
.fr .num b { font-weight:600; } .fr .num span { color:var(--muted); font-size:12px; margin-left:4px; }
.retwrap { overflow-x:auto; }
table.ret { width:100%; border-collapse:separate; border-spacing:4px; font-size:12.5px; margin-top:6px; }
.ret th { color:var(--muted); font-weight:500; text-align:center; padding:2px; }
.ret th:first-child, .ret td:first-child { text-align:left; white-space:nowrap; }
.ret td { text-align:center; padding:7px 4px; border-radius:7px; font-variant-numeric:tabular-nums; font-weight:600; }
.ret td.few { color:var(--muted); font-weight:500; background:transparent; border:1px dashed var(--line); }
.ret td.na { color:var(--muted); font-weight:400; }
.ret td.n { color:var(--muted); font-weight:500; text-align:right; }
/* health */
.health { display:grid; grid-template-columns:auto repeat(4,1fr); gap:12px; align-items:stretch; }
.health .t { display:flex; flex-direction:column; justify-content:center; padding-right:8px; }
.health .t h2 { margin:0; font-size:15px; font-weight:600; }
.hs { background:var(--card2); border-radius:12px; padding:10px 12px; display:flex; align-items:center; gap:10px; }
.hs .s { width:10px; height:10px; border-radius:50%; background:var(--mint); flex:none; }
.hs .s.w { background:var(--butter); }
.hs .v { font:600 18px Poppins; }
.hs .l { font-size:12px; color:var(--muted); line-height:1.25; }
.soon { font-size:12px; color:var(--muted); border:1px dashed var(--line); border-radius:10px; padding:7px 10px; margin-top:8px; }
@media (max-width: 1100px) { .row1 { grid-template-columns:1fr; } .kpis { grid-template-columns:repeat(3,1fr); } .groups { grid-template-columns:1fr 1fr; } }
@media (max-width: 720px) { main { padding:14px 12px 30px; } .kpis { grid-template-columns:1fr 1fr; } .groups, .row3 { grid-template-columns:1fr; } .groups .g[style] { grid-column:auto !important; } .health { grid-template-columns:1fr 1fr; } .health .t { grid-column:1/-1; } .sp { display:none; } .top h1 { font-size:19px; } .fr { grid-template-columns:104px 1fr 80px; } table.ret { min-width:420px; } }
</style>
</head>
<body>
<form id="f" class="keybar"><input id="key" type="password" autocomplete="off" placeholder="Admin key" aria-label="Admin key" /><button>Load</button></form>
<p id="msg" class="msg muted"></p>
<main id="dash"></main>
<template id="wm">${WORDMARK}</template>
<script>
${ADMIN_HELPERS}
const KEY = 'dibs.adminKey'
const SVGNS = 'http://www.w3.org/2000/svg'
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const keyEl = document.getElementById('key')
const msg = document.getElementById('msg')
const dash = document.getElementById('dash')
try { keyEl.value = sessionStorage.getItem(KEY) || '' } catch (e) {}
// force a theme for screenshots: ?theme=light / ?theme=dark
const theme = new URLSearchParams(location.search).get('theme')
if (theme === 'light') document.documentElement.classList.add('light')
if (theme === 'dark') document.documentElement.classList.add('dark')

const isNum = (v) => typeof v === 'number' && isFinite(v)
const fmt = (v) => isNum(v) ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : '0'
const round = (v) => Math.round(v)
function E(tag, props, kids) {
  const n = document.createElement(tag)
  if (props) for (const k in props) {
    if (k === 'class') n.className = props[k]
    else if (k === 'text') n.textContent = props[k]
    else n.setAttribute(k, props[k])
  }
  if (kids != null) for (const c of [].concat(kids)) if (c != null) n.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)))
  return n
}
function S(tag, props) { const n = document.createElementNS(SVGNS, tag); if (props) for (const k in props) n.setAttribute(k, props[k]); return n }
const small = (t) => E('small', { text: t })
const srcChip = (kind) => E('span', { class: 'src ' + (kind === 'ex' ? 'ex' : 'op'), text: kind === 'ex' ? 'Exact' : 'Opted-in' })
const wmClone = () => { const w = document.getElementById('wm').content.firstElementChild.cloneNode(true); w.classList.add('wm'); return w }

function pad(n) { return String(n).padStart(2, '0') }
function isoOf(d) { return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) }
function mondayOf(d) { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const dow = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - dow); return x }
function computeRange(bucket, range) {
  const today = new Date(); const to = isoOf(today)
  if (range === 'launch') return { from: '2026-11-05', to }
  if (range === '6m') return { from: isoOf(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1))), to }
  const m = mondayOf(today); m.setUTCDate(m.getUTCDate() - 49); return { from: isoOf(m), to }
}
const RANGE_LABEL = { '8w': 'in the last 8 weeks', '6m': 'in the last 6 months', launch: 'since 5 Nov' }
function weekLabel(s) { const d = new Date(s + 'T00:00:00Z'); return isNaN(d) ? s : d.getUTCDate() + ' ' + MON[d.getUTCMonth()] }

let bucket = 'week', range = '8w'

function chartBars(series, colors, h, labels) {
  const n = labels.length
  const max = Math.max(1, ...labels.map((_, i) => series.reduce((s, a) => s + (a[i] || 0), 0)))
  const svg = S('svg', { class: 'chart', viewBox: '0 0 400 ' + (h + 18), width: '100%', preserveAspectRatio: 'none' })
  svg.style.height = (h + 18) + 'px'
  labels.forEach((l, i) => {
    let y = h
    series.forEach((a, k) => { const bh = (a[i] || 0) / max * (h - 8); if (bh > 0) { svg.appendChild(S('rect', { x: i * 400 / n + 6, y: y - bh, width: 400 / n - 12, height: bh, rx: 4, fill: colors[k] })); y -= bh } })
    if (series.every((a) => !a[i])) svg.appendChild(S('rect', { x: i * 400 / n + 6, y: h - 2, width: 400 / n - 12, height: 2, rx: 1, fill: 'var(--bar)' }))
    if (i % (n > 8 ? 2 : 1) === 0 || i === n - 1) { const t = S('text', { x: i * 400 / n + 200 / n, y: h + 14, 'text-anchor': 'middle' }); t.textContent = l; svg.appendChild(t) }
  })
  return svg
}
function chartLine(a, color, h) {
  const n = a.length, max = Math.max(1, ...a)
  const pts = a.map((v, i) => [i * 400 / n + 200 / n, h - 6 - (v || 0) / max * (h - 16)])
  const svg = S('svg', { class: 'chart', viewBox: '0 0 400 ' + h, width: '100%', preserveAspectRatio: 'none' }); svg.style.height = h + 'px'
  svg.appendChild(S('polyline', { fill: 'none', stroke: color, 'stroke-width': 2.5, 'stroke-linejoin': 'round', points: pts.map((p) => p.join(',')).join(' ') }))
  pts.forEach((p) => svg.appendChild(S('circle', { cx: p[0], cy: p[1], r: 3.5, fill: color })))
  return svg
}
function key2(color, label) { const s = E('span'); const i = E('i'); i.style.background = color; s.append(i, label); return s }
function soon(t) { return E('div', { class: 'soon', text: t }) }
function chartCard(title, chip, keys, body) {
  const c = E('div', { class: 'card g' })
  const gh = E('div', { class: 'gh' }); gh.append(E('h2', { text: title }), srcChip(chip)); c.append(gh)
  if (keys && keys.length) { const kd = E('div', { class: 'key' }); keys.forEach((k) => kd.append(k)); c.append(kd) }
  body.forEach((nn) => c.append(nn)); return c
}

async function load() {
  const key = keyEl.value.trim()
  try { sessionStorage.setItem(KEY, key) } catch (e) {}
  msg.className = 'msg muted'; msg.textContent = 'Loading…'
  const r0 = computeRange(bucket, range)
  let r
  try { r = await fetch('/api/admin/stats?from=' + r0.from + '&to=' + r0.to + '&bucket=' + bucket, { headers: { 'x-admin-key': key }, cache: 'no-store' }) }
  catch (e) { msg.className = 'msg err'; msg.textContent = 'The server could not be reached.'; dash.replaceChildren(); return }
  if (!r.ok) { msg.className = 'msg err'; msg.textContent = 'Not found. Check the key.'; dash.replaceChildren(); return }
  let d
  try { d = await r.json() } catch (e) { msg.className = 'msg err'; msg.textContent = 'The server could not be reached.'; dash.replaceChildren(); return }
  if (!d || typeof d !== 'object') { msg.className = 'msg err'; msg.textContent = 'The server could not be reached.'; dash.replaceChildren(); return }
  msg.className = 'msg muted'; msg.textContent = ''
  render(d)
}

function render(d) {
  const buckets = Array.isArray(d.buckets) ? d.buckets : []
  const now = d.now || {}
  const funnel = d.funnel || {}
  const friendsOk = d.friendsOk === true
  const bw = bucket === 'month' ? 'month' : 'week'
  const labels = buckets.map((b) => b.label || '')
  const last = (a) => a[a.length - 1]
  const prev = (a) => a[a.length - 2]
  const col = (f) => buckets.map((b) => (b.opted && isNum(b.opted[f])) ? b.opted[f] : 0)
  const colx = (f) => buckets.map((b) => (b.exact && isNum(b.exact[f])) ? b.exact[f] : 0)
  const sumx = (f) => colx(f).reduce((s, x) => s + x, 0)
  const nimK = buckets.map((b) => round(((b.opted && b.opted.nimDeposited) || 0) / 1000))
  const usdCol = buckets.map((b) => ((b.exact && b.exact.usdCentsDelivered) || 0) / 100)

  const deltaEl = (cur, prv, unit) => { const t = deltaText(cur, prv, unit, bw); return E('span', { class: 'd ' + t.cls, text: t.text }) }
  function kpiShell(label, chip) { const k = E('div', { class: 'k' }); const h = E('div', { class: 'h' }); h.append(E('span', { text: label }), srcChip(chip)); const v = E('div', { class: 'v' }); k.append(h, v); k._v = v; return k }
  function pctInto(v, a, b) { const p = pctParts(a, b); v.textContent = ''; v.append(p.main, small(p.small)) }

  // header
  const top = E('div', { class: 'top' })
  top.append(wmClone(), E('h1', { text: 'Stats' }))
  const seg = E('div', { class: 'seg' })
  const bWeek = E('b', { class: bucket === 'week' ? 'on' : '', text: 'Week' })
  const bMonth = E('b', { class: bucket === 'month' ? 'on' : '', text: 'Month' })
  bWeek.addEventListener('click', () => { bucket = 'week'; range = '8w'; load() })
  bMonth.addEventListener('click', () => { bucket = 'month'; range = '6m'; load() })
  seg.append(bWeek, bMonth)
  const sel = E('select', { class: 'range', 'aria-label': 'Date range' })
  ;[['8w', 'Last 8 weeks'], ['6m', 'Last 6 months'], ['launch', 'Since launch (5 Nov 2026)']].forEach((o) => { const op = E('option', { value: o[0], text: o[1] }); sel.append(op) })
  sel.value = range
  sel.addEventListener('change', () => { range = sel.value; load() })
  const upd = E('span', { class: 'upd' })
  const t = d.updatedAt ? new Date(d.updatedAt) : null
  upd.append(E('span', { class: 'dot' }), 'Updated ' + (t && !isNaN(t) ? t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '–') + ' · cached 10 min')
  top.append(seg, sel, E('span', { class: 'sp' }), upd)

  // legend
  const leg = E('div', { class: 'legend' })
  const l1 = E('span', { class: 'l' }); l1.append(srcChip('ex'), ' Counted for everyone by the servers, no personal data')
  const l2 = E('span', { class: 'l' }); l2.append(srcChip('op'), ' Only from the ' + fmt(now.sharers) + ' people who share stats: a floor, not the full total')
  leg.append(l1, l2)

  // row1: hero + kpis
  const row1 = E('div', { class: 'row1' })
  const ns = col('boughtSaved')
  const hero = E('div', { class: 'hero' })
  const heroLab = E('div', { class: 'lab' }); heroLab.append('North star: cards bought after saving ', srcChip('op'))
  const big = E('div', { class: 'big' }); big.append(String(last(ns) || 0))
  if (isNum(last(ns)) && isNum(prev(ns)) && last(ns) + prev(ns) >= 5) { const x = last(ns) - prev(ns); if (x !== 0) big.append(E('small', { class: x > 0 ? 'up' : 'dn', text: (x > 0 ? '+' : '−') + Math.abs(x) + ' vs last ' + bw })) }
  const heroSub = E('div', { class: 'sub', text: 'This ' + bw + ' · ' + fmt(ns.reduce((s, x) => s + x, 0)) + ' ' + (RANGE_LABEL[range] || 'in range') })
  hero.append(heroLab, big, heroSub, chartBars([ns], ['#E8482A'], 70, labels))

  const kpis = E('div', { class: 'kpis' })
  const kDelta = (label, chip, series, unit) => { const k = kpiShell(label, chip); k._v.textContent = fmt(last(series)); k.append(deltaEl(last(series), prev(series), unit)); return k }
  kpis.append(kDelta('New users', 'op', col('newUsers')))
  kpis.append(kDelta(bucket === 'month' ? 'Monthly active' : 'Weekly active', 'op', col('active')))
  { const k = kpiShell('Goal within 7 days', 'op'); const g7 = now.goalWithin7 || {}; pctInto(k._v, g7.count, g7.base); k.append(E('span', { class: 'd low', text: 'New users with a 7-day window' })); kpis.append(k) }
  { const k = kpiShell('First deposit', 'op'); pctInto(k._v, funnel.firstDeposit, funnel.goalCreated); k.append(E('span', { class: 'd low', text: 'Of goals created' })); kpis.append(k) }
  { const k = kpiShell('NIM deposited', 'op'); k._v.append((last(nimK) || 0) + 'k', small('NIM')); k.append(deltaEl(last(nimK), prev(nimK), 'k')); kpis.append(k) }
  { const k = kpiShell('Active goals', 'op'); k._v.textContent = fmt(now.activeGoals); k.append(E('span', { class: 'd low', text: 'Right now' })); kpis.append(k) }
  { const k = kpiShell('Average goal', 'op'); if (isNum(now.avgGoalUsd)) { k._v.textContent = '$' + fmt(round(now.avgGoalUsd)); k.append(E('span', { class: 'd low', text: 'Active goals, USD' })) } else { k._v.textContent = '–'; k.append(E('span', { class: 'd low', text: 'Not collected yet' })) } kpis.append(k) }
  { const k = kpiShell('Delivered orders', 'ex'); const od = colx('ordersDelivered'); k._v.append(fmt(last(od)), small('$' + fmt(round(last(usdCol))))); k.append(deltaEl(last(od), prev(od))); kpis.append(k) }
  { const k = kpiShell('Gifts sent', 'ex'); if (friendsOk) { const gs = colx('giftsSent'); k._v.textContent = fmt(last(gs)); k.append(deltaEl(last(gs), prev(gs))) } else { k._v.textContent = '–'; k.append(E('span', { class: 'd low', text: 'Friends server did not answer' })) } kpis.append(k) }
  { const k = kpiShell('Median days to goal', 'op'); const md = medianDaysText(now.medianDaysToGoal); if (md != null) { k._v.textContent = md; k.append(E('span', { class: 'd low', text: 'From ' + fmt(now.reachedCount) + ' reached goals' })) } else { k._v.textContent = '–'; k.append(E('span', { class: 'd low', text: 'Too few reached goals yet' })) } kpis.append(k) }
  row1.append(hero, kpis)

  // groups: four charts + funnel
  const groups = E('div', { class: 'groups' })
  groups.append(chartCard('Growth', 'op', [key2('#E8482A', 'New users'), key2('var(--mint)', bucket === 'month' ? 'Monthly active' : 'Weekly active')], [chartBars([col('newUsers')], ['#E8482A'], 110, labels), chartLine(col('active'), 'var(--mint)', 70)]))
  groups.append(chartCard('Saving', 'op', [key2('#15896A', 'Deposits'), key2('#FFC94D', 'NIM deposited (thousands)')], [chartBars([col('deposits')], ['#15896A'], 110, labels), chartLine(nimK, '#FFC94D', 70), soon('Not collected yet: NIM withdrawn and net saved (needs a new event)')]))
  { const foot = E('div', { class: 'foot' }); foot.append('This ' + bw + ': ' + fmt(last(col('goalsCreated'))) + ' goals created · ' + fmt(last(col('goalsReached'))) + ' reached · ' + fmt(last(col('unlocks'))) + ' unlocks · delivered orders ' + fmt(last(colx('ordersDelivered'))) + ' ($' + fmt(round(last(usdCol))) + ') ', srcChip('ex'))
    groups.append(chartCard('Finishing', 'op', [key2('#E8482A', 'Bought after saving'), key2('#FFC94D', 'Instant')], [chartBars([col('boughtSaved'), col('boughtInstant')], ['#E8482A', '#FFC94D'], 110, labels), foot])) }
  { let body, keys
    if (friendsOk) { const foot = E('div', { class: 'foot', text: 'Friends on: ' + fmt(sumx('friendsRegistered')) + ' · expired: ' + fmt(sumx('giftsExpired')) + ' · board joins: ' + fmt(sumx('boardJoins')) }); body = [chartBars([colx('giftsSent'), colx('giftsOpened'), colx('wishlistAdds')], ['#15896A', '#2bc48f', '#FFC94D'], 110, labels), foot]; keys = [key2('#15896A', 'Gifts sent'), key2('#2bc48f', 'Opened'), key2('#FFC94D', 'Wishlist adds')] }
    else { body = [soon('Friends server did not answer')]; keys = [] }
    groups.append(chartCard('Social', 'ex', keys, body)) }
  // funnel card (spans two columns)
  const funCard = E('div', { class: 'card g', style: 'grid-column:span 2' })
  const fgh = E('div', { class: 'gh' }); fgh.append(E('h2', { text: 'Funnel from goal created' }), srcChip('op')); funCard.append(fgh)
  const fun = E('div', { class: 'fun' })
  const steps = [['Goal created', 'goalCreated'], ['First deposit', 'firstDeposit'], ['Goal reached', 'reached'], ['Unlocked', 'unlocked'], ['Card bought', 'bought']]
  const stepVals = steps.map((s) => [s[0], isNum(funnel[s[1]]) ? funnel[s[1]] : 0])
  const first = stepVals[0][1]
  stepVals.forEach((sv, i) => {
    const fr = E('div', { class: 'fr' })
    const bar = E('div', { class: 'bar' }); const fill = E('i'); fill.style.width = (first ? sv[1] / first * 100 : 0) + '%'; bar.append(fill)
    const num = E('span', { class: 'num' }); num.append(E('b', { text: fmt(sv[1]) }))
    if (i > 0) num.append(E('span', { text: funnelPct(sv[1], stepVals[i - 1][1]) }))
    fr.append(E('span', { text: sv[0] }), bar, num); fun.append(fr)
  })
  funCard.append(fun, E('div', { class: 'foot', text: 'All time. Catalogue views and the card sheet are not collected yet, so the funnel starts at goal created. % = share of the step before; hidden under 10.' }))
  groups.append(funCard)

  // row3: retention + what to work on
  const row3 = E('div', { class: 'row3' })
  const retCard = E('div', { class: 'card g' })
  const rgh = E('div', { class: 'gh' }); rgh.append(E('h2', { text: 'Retention by start week' }), srcChip('op')); retCard.append(rgh)
  const wrap = E('div', { class: 'retwrap' })
  const table = E('table', { class: 'ret' })
  const hr = E('tr');['Start week', 'People', 'Week 1', 'Week 2', 'Week 4', 'Week 8'].forEach((h) => hr.append(E('th', { text: h }))); table.append(hr)
  ;(d.cohorts || []).forEach((c) => {
    const tr = E('tr')
    tr.append(E('td', { text: weekLabel(c.start) }), E('td', { class: 'n', text: fmt(c.people) }))
    ;[c.w1, c.w2, c.w4, c.w8].forEach((w) => { const r = retentionCell(c.people, w); const td = E('td', { text: r.text }); if (r.cls !== 'heat') td.className = r.cls; else td.style.background = 'rgba(var(--heat),' + r.shade + ')'; tr.append(td) })
    table.append(tr)
  })
  wrap.append(table); retCard.append(wrap, E('div', { class: 'foot', text: 'Share who opened Dibs again in that week. – nobody started that week. n<5: fewer than 5 people, no %. · not reached yet.' }))
  row3.append(retCard)

  const workCard = E('div', { class: 'card g' })
  const wgh = E('div', { class: 'gh' }); wgh.append(E('h2', { text: 'What to work on' })); workCard.append(wgh)
  const wfun = E('div', { class: 'fun', style: 'gap:8px;font-size:13px' })
  const items = workItems(d, buckets, bw, col, colx, friendsOk)
  if (items.length) items.forEach((i) => wfun.append(i))
  else wfun.append(E('div', { class: 'soon', style: 'margin:0', text: 'Not enough data yet. Hints appear once a step has at least 10 people.' }))
  workCard.append(wfun, E('div', { class: 'foot', text: 'The largest drops and changes, picked by fixed rules. Shown only for steps with 10 or more people.' }))
  row3.append(workCard)

  // health
  const health = E('div', { class: 'card health' })
  const ht = E('div', { class: 't' }); const hchip = srcChip('ex'); hchip.style.marginTop = '4px'; ht.append(E('h2', { text: 'Health' }), hchip); health.append(ht)
  const healthTile = (value, label, bad) => { const hs = E('div', { class: 'hs' }); hs.append(E('span', { class: 's' + (bad ? ' w' : '') }), E('div', null, [E('div', { class: 'v', text: value }), E('div', { class: 'l', text: label })])); return hs }
  // All four read the latest bucket ("this week" / "this month" by the switch).
  const failed = last(colx('ordersFailed')), slow = last(colx('slow')), b429 = last(colx('bitrefill429'))
  const ans = last(colx('catalogAnswers')), fb = last(colx('catalogFallback'))
  health.append(healthTile(fmt(failed), 'Failed orders this ' + bw, failed > 0))
  health.append(healthTile(fmt(slow), 'Slow orders (over 10 min) this ' + bw, slow > 0))
  health.append(healthTile(fmt(b429), 'Bitrefill 429s this ' + bw, b429 > 0))
  { let val, bad; if (ans > 0) { const rate = Math.round(fb / ans * 1000) / 10; val = rate + '%'; bad = rate >= 5 } else { val = fmt(fb); bad = fb > 0 } health.append(healthTile(val, 'Catalogue answers with fallback prices this ' + bw, bad)) }

  dash.replaceChildren(top, leg, row1, groups, row3, health)
}

// "What to work on" (spec section 5): max three, fixed neutral rules. Butter dot for a drop / under 50 %, mint otherwise.
function workItems(d, buckets, bw, col, colx, friendsOk) {
  const out = []
  const workItem = (dotW, bold, line) => { const hs = E('div', { class: 'hs' }); hs.append(E('span', { class: 's' + (dotW ? ' w' : '') }), E('div', null, [E('b', { text: bold }), line ? E('div', { class: 'l', text: line }) : null].filter(Boolean))); return hs }
  const isN = (v) => typeof v === 'number' && isFinite(v)
  const now = d.now || {}, funnel = d.funnel || {}
  // 1. largest funnel drop among steps whose "from" is 10 or more
  const steps = [['Goal created', 'goalCreated'], ['First deposit', 'firstDeposit'], ['Goal reached', 'reached'], ['Unlocked', 'unlocked'], ['Card bought', 'bought']]
  let worst = null
  for (let i = 1; i < steps.length; i++) { const from = funnel[steps[i - 1][1]], to = funnel[steps[i][1]]; if (isN(from) && from >= 10 && isN(to)) { const p = to / from * 100; if (!worst || p < worst.p) worst = { p, from: steps[i - 1][0], to: steps[i][0] } } }
  if (worst) { let line = 'Biggest drop in the funnel.'; if (isN(now.activeGoals) && now.activeGoals > 0) line += ' ' + now.activeGoals + ' goals are still running.'; out.push(workItem(true, worst.from + ' to ' + worst.to + ': ' + Math.round(worst.p) + '%', line)) }
  // 2. week 4 return across cohorts with 5+ people
  const cs = (d.cohorts || []).filter((c) => isN(c.people) && c.people >= 5 && isN(c.w4))
  if (cs.length) {
    const vals = cs.map((c) => c.w4 / c.people * 100)
    const a = Math.round(Math.min.apply(null, vals)), b = Math.round(Math.max.apply(null, vals)), avg = vals.reduce((s, x) => s + x, 0) / vals.length
    const band = avg >= 55 ? 'Most start weeks open Dibs again after a month.' : avg >= 40 ? 'About half of each start week opens Dibs again after a month.' : avg >= 25 ? 'Fewer than half of each start week open Dibs again after a month.' : 'Few start weeks open Dibs again after a month.'
    out.push(workItem(avg < 50, 'Week 4 return: ' + (a === b ? a + '%' : a + ' to ' + b + '%'), band))
  }
  // 3. a metric that rose four buckets in a row (latest value 10 or more)
  const metrics = [['New users', col('newUsers')], ['Active', col('active')], ['Deposits', col('deposits')], ['NIM deposited', col('nimDeposited')], ['Cards bought after saving', col('boughtSaved')]]
  if (friendsOk) metrics.push(['Gifts sent', colx('giftsSent')])
  for (const m of metrics) { const s = m[1]; if (s.length >= 4 && isN(s[s.length - 1]) && s[s.length - 1] >= 10) { const t = s.slice(-4); let up = true; for (let i = 1; i < 4; i++) if (!(t[i] > t[i - 1])) up = false; if (up) { out.push(workItem(false, m[0] + ' went up 4 ' + bw + 's in a row.', '')); break } } }
  return out.slice(0, 3)
}

document.getElementById('f').addEventListener('submit', (e) => { e.preventDefault(); load() })
if (keyEl.value) load()
</script>
</body>
</html>`
