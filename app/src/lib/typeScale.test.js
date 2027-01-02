// v1.1.10 type scale: every text size in the CSS is a --fs-* token (styles.css :root) or one of the exceptions below,
// form fields never go under 16 px (iOS zooms the page on a smaller field), and no .jsx file sets a size inline.
// REPORT=1 node --test src/lib/typeScale.test.js prints every size that is not a token, with its exception.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const SRC = new URL('../', import.meta.url)
const CSS = ['styles.css', 'theme-dark.css', 'theme-light.css', 'chunky.css']
const read = (f) => readFileSync(new URL(f, SRC), 'utf8')

// Rules as { file, selector, body } (comments removed; @media and @keyframes blocks are walked into).
function rules(file) {
  const src = read(file).replace(/\/\*[\s\S]*?\*\//g, '')
  const out = []
  let start = 0
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '{') {
      const prelude = src.slice(start, i).trim()
      if (prelude.startsWith('@')) { start = i + 1; continue }
      const end = src.indexOf('}', i)
      out.push({ file, selector: prelude.replace(/\s+/g, ' '), body: src.slice(i + 1, end) })
      i = end
      start = end + 1
    } else if (src[i] === '}') start = i + 1
  }
  return out
}

// The size a declaration sets: { token } for var(--fs-*), { px } for a pixel size, { inherit } for font: inherit.
function sizes(body) {
  const out = []
  for (const m of body.matchAll(/(?:^|;)\s*(font-size|font)\s*:\s*([^;]+)/g)) {
    const v = m[2].trim()
    if (v === 'inherit') { out.push({ prop: m[1], inherit: true }); continue }
    const tok = v.match(/var\(--fs-([a-z]+)\)/)
    if (tok) { out.push({ prop: m[1], token: tok[1] }); continue }
    const px = v.match(/(\d+(?:\.\d+)?)px/)
    if (px) out.push({ prop: m[1], px: Number(px[1]) })
    else out.push({ prop: m[1], other: v })
  }
  return out
}

const TOKENS = Object.fromEntries([...read('styles.css').matchAll(/--fs-([a-z]+):\s*(\d+)px/g)].map((m) => [m[1], Number(m[2])]))

const BUTTON = 'button or pill: keeps its own size'
const FIELD = 'form field: 16 px or more'
const GLYPH = 'decorative glyph (icon letter, chevron, badge digit)'
const LOGO = 'letter inside a logo tile'
const RING = 'ring percentage or ring readout'
const CODE = 'code box (monospace)'
const ONBOARD = 'onboarding hero title and its drawings'
const EXCEPTIONS = {
  'body': 'root size 16 px: fields and unsized text inherit it (iOS zooms on a field under 16 px)',
  '.btn': BUTTON, '.btn.small': BUTTON, '.pill': BUTTON, '.pills .pill': BUTTON, '.pill small': BUTTON, '.hero .acts .btn': BUTTON,
  '.hero .acts .btn.cap small': BUTTON, '.nbtn': BUTTON, '.ob-skip': BUTTON, '.link-danger': BUTTON, '.btn-sm': BUTTON,
  '.stats-card .sc-btns .btn': BUTTON, '.wk-btn': BUTTON, '.news-more': BUTTON, '.cb-pill': BUTTON, '.btn.bsee': BUTTON,
  '.bsheet-pair .btn': BUTTON, '.rw-claim': BUTTON, '.bstamp-share': BUTTON, '.btn.quest-btn': BUTTON,
  '.btn-text-danger': BUTTON, '.bs2-choice b': 'the Card sheet value / region choice buttons: 17 px Poppins 800 (Dibs 2.0 part 21, shrinks to the 15 strong token on long values)',
  'textarea.invoice': FIELD, '.name-input': FIELD, '.name-edit input': FIELD, '.cat-search input': FIELD, '.ob2-field input': FIELD,
  '.trust i': GLYPH, '.notice .ic': GLYPH, '.ferr::before': GLYPH, '.toast i': GLYPH, '.more-btn': GLYPH, '.sheet-row .si:not(.blogo)': GLYPH,
  '.tl-ic': GLYPH, '.tl-badge': GLYPH, '.sheet-row > span.chev:not(.si)': GLYPH, '.name-val .chev': GLYPH, '.name-clear': GLYPH,
  '.prof-avatar': GLYPH, '.wk-next .chev': GLYPH, '.lvl-top .chev': GLYPH, '.prof-id-top .chev': GLYPH, '.lvl-how .chev': GLYPH, '.about-card .price-chip > i': GLYPH, '.og-offer .chev': GLYPH,
  '.resume-x': GLYPH,
  '.po-rw-gap .chev': GLYPH, '.po-home .chev': GLYPH, '.po-how-faq .chev': GLYPH, '.quest-strip2 .chev': GLYPH,
  '.bs-vals .price-chip > i': GLYPH, '.bs-est > i': GLYPH, '.hiw-ring b': GLYPH, '.lvl-hex b': GLYPH, '.bstamp-lvl b': GLYPH, '.stamp': GLYPH,
  '.newgoal-disc': GLYPH,
  '.blogo.letter': LOGO, '.ut-logo .blogo.letter': LOGO, '.plan-head .blogo.letter, .codecard .blogo.letter': LOGO, '.gift-face .gift-logo.letter': LOGO,
  '.gtile .blogo.letter': LOGO, '.gtile.big .blogo.letter': LOGO, '.bs-card .blogo.letter': LOGO,
  '.hero .n': 'the Home card saved amount: 24 px (v1.1.10 fix, heading too weak)',
  '.dq-done-h': 'the Day done stamp title: 22 px (v1.2.0, listed exception, no token sits between heading 18 and title 26)',
  '.recap-amt': 'the weekly recap amount: 22 px (v1.3.0, listed exception, never wraps, no token between heading 18 and title 26)',
  '.done-stamp': 'the Dibs! stamp on the code screen: 30 px Poppins 800 (Dibs 2.0 part 19, between display 32 and title 26, its own stamped look)',
  '.tkt-cover': BUTTON, // the butter reveal cover on the code screen: 16 px Poppins 700 (Dibs 2.0 part 19)
  '.tkt-code': CODE, // the code / pin box: 19 px Poppins 800 (Dibs 2.0 part 19, the boxed gift card code)
  '.done-strip-cell b': 'the stats strip number: 16 px Poppins 800 (Dibs 2.0 part 19, between strong 15 and heading 18)',
  '.done-new2.chunk-btn': BUTTON, // the Start a new goal bar button: 17 px (Dibs 2.0 part 19, like the other chunky bar buttons)
  '.done-new2-plus': GLYPH, // the "+" on the new-goal button: 22 px Poppins 800
  '.ring-wrap .pct': RING,'.hero .ring-wrap .pct': RING, '.gd2 .ring-wrap .pct': RING, '.ring-wrap.ready .pct .gap': RING, '.ring-wrap.ready .pct small': RING,
  '.gd2 .n': 'the Goal details saved amount: 25 px (Dibs 2.0 part 8a, no token between heading 18 and title 26)',
  '.code-box': CODE, '.lab .log': CODE, '.acct b': CODE, '.codecard .face.b .code-box': CODE, '.tl-tx': CODE, '.rw-box': CODE, '.tk-code': CODE,
  '.diag-box': CODE, // Copy diagnostics readout: 11 px monospace, the approved listed exception (v1.2.8)
  '.splash-greet': 'the splash greeting line: clamp(17px, 5.87vw, 22px) (Dibs 2.0, listed exception; 22 px target, scales to a 17 px floor on narrow screens, no token between heading 18 and title 26)',
  '.ob2-btn': BUTTON, // the chunky onboarding button: 17 px Poppins 700 (Dibs 2.0 part 3a)
  '.mbadge-tag': 'the month badge tag: 11 px Poppins 800, three-letter month (Dibs 2.0 part 7a, no token under 12)',
  '.month-tag': 'the monthly challenge overline: 11 px Poppins 800 (Dibs 2.0 part 7a, no token under 12)',
  '.month-title': 'the monthly challenge title: 20 px Poppins 700 (Dibs 2.0 part 7a, no token between heading 18 and title 26)',
  '.month-sub': 'the monthly challenge sub line: 12.5 px (Dibs 2.0 part 7a, between label 12 and meta 13)',
  '.q3-name': 'the daily/weekly quest title: 16 px Poppins 700 (Dibs 2.0 part 7b, between strong 15 and heading 18)',
  '.gd-bar-btn': BUTTON, // the Goal details fixed bar button: 17 px (Dibs 2.0 part 8b, like the onboarding chunky button)
  '.ab2-chip': 'the About card chips: 12.5 px Poppins 600 (Dibs 2.0 part 8b, between label 12 and meta 13)',
  '.notice .safe': 'the Notice safe line: 12.5 px Poppins 600 (Dibs 2.0 part 14, between label 12 and meta 13)',
  '.tl-goal': 'the History row sub line: 12.5 px (Dibs 2.0 part 10, one line with ellipsis, between label 12 and meta 13)',
  '.m2-tx small': 'the More row sub line: 12.5 px (Dibs 2.0 part 12, one line with ellipsis, between label 12 and meta 13)',
  '.bigup-tx b': 'the big-update sheet row title: 16 px Poppins 700 (Dibs 2.0 part 21, between strong 15 and heading 18)',
  '.ins-h1, .lk-h1': 'the Insights and My look page titles: 28 px Poppins 800 (Dibs 2.0 part 22, above the 26 title token, like the other v2 screen titles)',
  '.ins-ring-tx b': 'the weeks-saved "{n} of 8": 22 px Poppins 800 (Dibs 2.0 part 22, between heading 18 and title 26)',
  '.ins-bar-n': 'the weekly bar value label: 10 px Poppins 700 (Dibs 2.0 part 22, sits above each bar, under the 12 label token)',
  '.ins-bar-d': 'the weekly bar week label: 9.5 px Inter (Dibs 2.0 part 22, all 8 labels must fit at 320 px, under the 12 label token)',
  '.rankpath-name': 'the ranks-path rank name: 10.5 px Poppins 600 (Dibs 2.0 part 22, six names must fit at 320 px, under the 12 label token)',
  '.m2-new': 'the More "New" pill on What\'s new: 11.5 px Poppins 700 (Dibs 2.0 part 12, under the 12 label token)',
  '.po-h1': 'the Rewards page title: 28 px Poppins 700 (Dibs 2.0 part 11, above the 26 title token, this screen only)',
  '.po-total': 'the Rewards total earned amount: 44 px Poppins 700 (Dibs 2.0 part 11, the page headline figure, above the 32 display token)',
  '.po-total small': 'the Rewards total NIM unit: 22 px Poppins 700 (Dibs 2.0 part 11, between heading 18 and title 26)',
  '.po-from': 'the Rewards "Paid by / since" pill: 12.5 px Poppins 600 (Dibs 2.0 part 11, between label 12 and meta 13)',
  '.po-first-s': 'the Rewards first-reward sub line in Dib\'s bubble: 13.5 px (Dibs 2.0 part 11, between meta 13 and body 14)',
  '.sv-title': 'the Savings page title: 28 px Poppins 700 (Dibs 2.0 part 9, above the 26 title token, this screen only)',
  '.sv-total .n': 'the Savings total saved amount: 36 px Poppins 700 (Dibs 2.0 part 9, above the 32 display token)',
  '.sv-fact-lab, .sv-fact-sub': 'the Earned / Pool box label and sub line: 11.5 px (Dibs 2.0 part 9, under the 12 label token)',
  '.sv-fact-val, .sv-wk-next-line': 'the Earned / Pool box value and the Next up line: 14.5 px Poppins 600 (Dibs 2.0 part 9, between body 14 and strong 15)',
  '.sv-conv-in': 'the NIM converter amount field: 22 px Poppins 700 (Dibs 2.0 part 9, a field, over 16 px, between heading 18 and title 26)',
  '.sv-wk-status b, .sv-ins-tx b': 'the This week status sentence and the Insights title: 16 px Poppins 700 (Dibs 2.0 part 9, between strong 15 and heading 18)',
  '.sv-wk-next-tx small': 'the Next up overline: 10.5 px Poppins 700 (Dibs 2.0 part 9, under the 12 label token)',
  '.cat-h1': 'the Catalog title: 28 px Poppins 700 (Dibs 2.0 part 15, above the 26 title token, this screen only)',
  '.coll-card-title': 'the Collection card title: 20 px Poppins 700 (Dibs 2.0.2, no token between heading 18 and title 26, matches the monthly challenge card title)',
  '.coll-sum-num b': 'the collection "{got}" headline figure: 40 px Poppins 800 (Dibs 2.0.2, the page headline figure, above the 32 display token, like .pt-num)',
  '.plan-title': 'the Plan goal title: 24 px Poppins 700 (Dibs 2.0 part 16, between heading 18 and title 26)',
  '.plan-meta span': 'the Region / Delivered box labels: 11.5 px (Dibs 2.0 part 16, under the 12 label token)',
  '.pt-label': 'the target card tag: 11 px Poppins 800 small caps (Dibs 2.0 part 16, under the 12 label token)',
  '.pt-num': 'the target amount: 40 px Poppins 700 (Dibs 2.0 part 16, the page headline figure, above the 32 display token)',
  '.pt-margin': 'the target margin pill: 12.5 px Poppins 700 (Dibs 2.0 part 16, between label 12 and meta 13)',
  '.pt-rows > div': 'the target card inner rows: 13.5 px (Dibs 2.0 part 16, between meta 13 and body 14)',
  '.plan-source': 'the Bitrefill price note: 12.5 px (Dibs 2.0 part 16, between label 12 and meta 13)',
  '.unl2-h1': 'the Unlock title: 28 px Poppins 700 (Dibs 2.0 part 17, above the 26 title token, this screen only)',
  '.unl2-change': 'the What changes rows: 14.5 px Poppins 600 (Dibs 2.0 part 17, between body 14 and strong 15)',
  '.title.pay-title': 'the Redeem title: 28 px Poppins 700 (Dibs 2.0 part 18, above the 26 title token, this screen only)',
  '.rd-title': 'the reading-pages title: 28 px Poppins 800 (Dibs 2.0 part 20, above the 26 title token, these screens only)',
  '.rd-legal-short p': 'the Privacy/Terms short-version sentence: 16 px Poppins 600 (Dibs 2.0 part 20, between strong 15 and heading 18)',
  '.frd-hero-name': 'the friend profile hero name: 24 px Poppins 800 (Dibs 2.0 part 24, between heading 18 and title 26)',
  '.frd2-badge small': 'the friend profile badge name: 11.5 px Poppins 600 (Dibs 2.0 part 24, up to two lines, under the 12 label token)',
  '.frd-gift-cta': BUTTON, // the cream "Call dibs on it" button on a wishlist tile: 12.5 px Poppins 800 (Dibs 2.0 part 24)
  '.frd2-mrow-tx b': 'the goal menu row title: 16 px Poppins 700 (Dibs 2.0 part 24, between strong 15 and heading 18)',
  '.frd2-mrow-chev': GLYPH, // the goal menu row chevron (Dibs 2.0 part 24)
  '.pref2-title': 'the Add an account title: 28 px Poppins 800 (Dibs 2.0 part 24, above the 26 title token, this screen only)',
  '.pref2-mid b': 'the Add an account brand name: 16 px Poppins 700 (Dibs 2.0 part 24, between strong 15 and heading 18)',
  '.pref2-add': GLYPH, // the coral "+" square on a brand row (Dibs 2.0 part 24)
  '.addn-sum-title': 'the Add NIM goal summary title: 16 px Poppins 700 (Dibs 2.0 part 25, between strong 15 and heading 18)',
  '.addn-amt-in': FIELD, // the Add NIM amount field: 44 px Poppins 800, clamps down to 34 px so long amounts fit at 320 px
  '.addn-amt-unit': 'the Add NIM "NIM" unit: 20 px Poppins 800 (Dibs 2.0 part 25, between heading 18 and title 26)',
  '.pool-name': 'the pool name on the Add card and the picker rows: 16 px Poppins 700 (Dibs 2.0 part 25, between strong 15 and heading 18)',
  '.pay2-node': GLYPH, // the step path node digit: 16 px Poppins 700 inside a 44x42 tile (Dibs 2.0 part 18)
  '.pay2-brand-name': 'the Redeem card brand name: 16 px Poppins 700 (Dibs 2.0 part 18, between strong 15 and heading 18)',
  '.pay2-price': 'the Redeem card price: 16 px Poppins 700 (Dibs 2.0 part 18, between strong 15 and heading 18)',
  '.chunk-btn.pay2-change': BUTTON, // the small Change card button: 12.5 px Poppins 700 (Dibs 2.0 part 18)
  '.pay2-total-main b': 'the Redeem pay total: 40 px Poppins 700 (Dibs 2.0 part 18, the page headline figure, above the 32 display token)',
  '.pay2-rows > div': 'the Redeem pay inner rows: 13.5 px (Dibs 2.0 part 18, between meta 13 and body 14)',
  '.pay2-email input.email': FIELD,
  '.gtile-pill': 'the delivery tag on a gift tile: 11 px Poppins 700 (Dibs 2.0 part 15, under the 12 label token)',
  '.gtile.big .gtile-bot b': 'the big gift tile name: 16 px Poppins 700 (Dibs 2.0 part 15, between strong 15 and heading 18)',
  '.ob2-dib-big .ob2-line': ONBOARD, '.ob2-dib-side .ob2-line': ONBOARD, // Dib's bubble: 20 px (big) / 17 px (side)
  '.ob2-dib-big.ob2-kb .ob2-line': ONBOARD, // the name screen with the keyboard up: the big bubble line drops to 17 px
  '.ob-title': ONBOARD, '.gc-label': ONBOARD, '.gc-value': ONBOARD, '.gc-name': ONBOARD, '.coin': ONBOARD, '.coin.c2': ONBOARD,
  '.ir-mid b': ONBOARD, '.ir-mid span': ONBOARD, '.ir-earn': ONBOARD, '.ccard .cc-label': ONBOARD, '.ccard b': ONBOARD, '.cc-copy': ONBOARD,
  '.wl-tile-name': 'the wishlist gift-card tile name: 17 px Poppins 800 cream (Dibs 2.0 part 26, the Catalog tile family, up to two lines)',
  '.ms-pop-pct': 'the milestone pop percent: 48 px Poppins 800 coral (Dibs 2.0 part 27b, the pop headline figure, above the 32 display token)',
  '.po-m-amount': 'the reward moment amount: 48 px Poppins 800, shrinks to 36 so long pool growth fits at 320 px (Dibs 2.0 part 27a, the popup headline figure, above the 32 display token)',
  '.po-m-amount small': 'the reward moment NIM unit: 20 px Inter 600 (Dibs 2.0 part 27a, between heading 18 and title 26)',
  '.sm-poster-amt': 'the month poster amount: 40 px Poppins 800, shrinks to 28 so long amounts fit at 320 px (Dibs 2.0 part 27a, the poster headline figure, above the 32 display token)',
  '.sm-poster-letter': LOGO, // a brand initial inside a month poster logo tile: 11 px Poppins 700
  '.av-sheet-name': 'the Your-avatar sheet name: 22 px Poppins 800 (Dibs 2.0.1, between heading 18 and title 26, one line beside the story)',
  '.gin-instant': 'the Get it now "Instant" pill: 11 px Poppins 700 uppercase (Dibs 2.1, under the 12 label token, like the other small pills)',
  '.cp-amt-v': 'the chip-in amount field: 40 px Poppins 700 (v2.2, the typed amount headline, above the 32 display token, like the Add / target amount)',
  '.cp-done h2': 'the chip-in done / checking / unseen title: 21 px Poppins 600 (v2.2, no token between heading 18 and title 26, like dq-done-h)',
  '.tg-sheet h2': 'the Say thanks sheet title: 21 px Poppins 600 (v2.2.2, no token between heading 18 and title 26, like cp-done h2)',
  '.tg-h': 'the together moment title: 22 px Poppins 600 (v2.2.2, no token between heading 18 and title 26, like the other moment titles)',
  '.tg-msg-field': FIELD, // the thanks message field: 16 px (v2.2.2, a form field, never under 16 px so iOS does not zoom)
}

const ALL = CSS.flatMap(rules)

test('the seven tokens are defined once in styles.css with their sizes', () => {
  assert.deepEqual(TOKENS, { display: 32, title: 26, heading: 18, strong: 15, body: 14, meta: 13, label: 12 })
  for (const t of Object.keys(TOKENS)) assert.equal([...read('styles.css').matchAll(new RegExp(`--lh-${t}:`, 'g'))].length, 1, `--lh-${t}`)
})

test('every font-size and font shorthand size is a token, inherit, or a listed exception', () => {
  const report = []
  for (const r of ALL) for (const s of sizes(r.body)) {
    if (s.token) { assert.ok(s.token in TOKENS, `${r.file} ${r.selector}: unknown token --fs-${s.token}`); continue }
    if (s.inherit) continue
    assert.ok(s.px != null, `${r.file} ${r.selector}: ${s.prop} with no size I can read (${s.other})`)
    const why = EXCEPTIONS[r.selector]
    assert.ok(why, `${r.file} ${r.selector}: ${s.px}px is not a token and not an exception`)
    report.push(`${r.file}  ${r.selector}  ${s.px}px  ${why}`)
  }
  if (process.env.REPORT) console.log(report.join('\n'))
})

test('no exception is left unused (the list matches the CSS)', () => {
  const used = new Set(ALL.filter((r) => sizes(r.body).some((s) => s.px != null)).map((r) => r.selector))
  for (const sel of Object.keys(EXCEPTIONS)) assert.ok(used.has(sel), `exception ${sel} sets no pixel size`)
})

test('no input, textarea or select is ever under 16 px', () => {
  const field = /(^|[\s,>+~(])(input|textarea|select)\b|\.name-input\b/
  const checked = []
  for (const r of ALL) {
    if (!field.test(r.selector)) continue
    for (const s of sizes(r.body)) {
      if (s.inherit) continue // takes the parent's size: the body's 16 px (checked below)
      const px = s.token ? TOKENS[s.token] : s.px
      assert.ok(px >= 16, `${r.file} ${r.selector}: ${px}px is under 16 px`)
      checked.push(r.selector)
    }
  }
  assert.ok(checked.length >= 6, 'the field rules were found')
  const body = ALL.find((r) => r.selector === 'body')
  assert.equal(sizes(body.body)[0].px, 16, 'fields that inherit get the body size')
})

test('no .jsx file sets a text size inline (style fontSize or font)', () => {
  const walk = (dir) => readdirSync(new URL(dir, SRC), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}${d.name}/`) : [`${dir}${d.name}`]))
  const jsx = walk('').filter((f) => f.endsWith('.jsx'))
  assert.ok(jsx.length > 20)
  for (const f of jsx) {
    const src = read(f)
    assert.ok(!/fontSize|\bfont\s*:/.test(src), `${f} sets a size inline`)
    // The only SVG text size: the "III" drawn inside a badge medal (a decorative glyph).
    const svg = [...src.matchAll(/font-size="(\d+)"/g)]
    if (f !== 'components/Badge.jsx') assert.equal(svg.length, 0, `${f} has an SVG text size`)
  }
})
