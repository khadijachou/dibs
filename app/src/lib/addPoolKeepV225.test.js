// Dibs 2.0 part 25 guard: Add NIM, Change your pool and Keep in your wallet were restyled to the chunky v2 look. The
// restyle is display only, so every money-moving onClick / onChange / disabled expression on these screens must survive
// the change verbatim, no lib file other than i18n.js may differ from the base commit, and the one new string
// (keep_all_chosen) must exist in all three languages with no em dash and no "!".
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'

const SRC = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, SRC), 'utf8')

// The exact expressions listed in the part 25 STEP 0 report. Each must appear verbatim in the restyled source.
const GOAL = read('screens/Goal.jsx')
const POOL = read('components/PoolPicker.jsx')
const KEEP = read('components/KeepInWallet.jsx')

const EXPECT = [
  // Add NIM (screens/Goal.jsx): the amount field handler, the quick chips, the two fix pills, the pool row and the bar.
  [GOAL, 'const left = digitsBefore(el.value, el.selectionStart)'],
  [GOAL, 'setAmount(next)'],
  [GOAL, "onClick={() => setAmount(String(q.value))}"],
  // Dibs 2.1.16 (first deposit): the first-time chip row adds a faded "above the wallet" marker (q.dim). The selected
  // "on" state and the money-moving onClick above are unchanged.
  [GOAL, "className={`pill${amountNim === q.value ? ' on' : ''}${q.dim ? ' fd-dim' : ''}`}"],
  [GOAL, 'onClick={() => setAmount(String(MIN_NEW_STAKER_NIM))}'],
  [GOAL, 'onClick={() => setAmount(String(Math.floor(balance)))}'],
  [GOAL, 'onChange={(a) => { if (setChoice(a)) setPoolChoice(getChoice()) }}'],
  [GOAL, 'disabled={busy || !!pend}'],
  [GOAL, 'disabled={busy || !!pend || invalid || balance == null || switchPaused}'],
  [GOAL, 'onClick={add}'],
  // Pool picker and SwitchPoolSheet (components/PoolPicker.jsx).
  [POOL, 'onClick={() => setOpen(true)}'],
  [POOL, 'onUse={(a) => { onChange(a); setOpen(false) }}'],
  [POOL, 'onClick={() => setSel(p.address)}'],
  [POOL, 'onClick={() => onUse(selected.address)}'],
  // Dibs 2.1.8 (change-pool): the switch picker now also locks a pool the service marks 'off', so the current-pool-only
  // guard became `locked = current || not pickable`. The money-moving move button below is unchanged.
  [POOL, 'onClick={() => !locked && setSel(p.address)}'],
  [POOL, 'disabled={locked}'],
  [POOL, 'aria-checked={on || false}'],
  [POOL, 'disabled={!selected} onClick={() => selected && onPick(selected)}'],
  // Keep in your wallet (components/KeepInWallet.jsx).
  [KEEP, 'disabled={single}'],
  [KEEP, 'onClick={() => !single && setPicked((p) => toggle(p, r.id))}'],
  [KEEP, 'disabled={!canDo} onClick={confirm}'],
]

test('every onClick / onChange / disabled expression from the part 25 report survives verbatim', () => {
  for (const [src, expr] of EXPECT) assert.ok(src.includes(expr), `missing verbatim: ${expr}`)
})

// Pool logos are shown as sent, never redrawn: the <img> source is still the validated data URL, and the fallback is a
// letter tile (never the logo recoloured). The validity rule lives in lib/pools.js (unchanged, checked below).
test('pool logos are shown as sent and fall back to a letter tile', () => {
  assert.ok(POOL.includes('<img className="pool-logo" src={pool.logo}'), 'the logo is still the <img> from pool.logo')
  assert.ok(POOL.includes('pool-fallback'), 'a pool with no valid logo gets a letter tile')
})

// No part-25 lib logic changed: only i18n.js (the one new key), poster.js (the month image redrawn in Dibs 2.0 part
// 27a, display only) and news.js (the 2.0.0 release set the What's new date, content only) may differ from the base
// commit. Dibs 2.0.1 adds animal avatars (display and local choice only): the new avatars.js, the avatar read/write
// helpers in looks.js and the avatar branch of gatherAvatar in friends.js are allowed too. Test files are ignored.
const BASE = '84132ea' // Dibs 2.0 part 24, the base of part 25
// Dibs 2.0.2 adds the Collection (display only, derived from data already on the phone): the new collection.js is allowed.
// Dibs 2.1 "Get it now" (instant buy) adds instant.js and threads kind: 'instant' through the ledger so instant records
// never count as savings and earn their own 50 XP: goals.js (isSavingGoal / createInstant / dropInstant), goalOrder.js,
// profileStats.js, yearRecap.js, boards.js (the isSavingGoal filters), xp.js (the 50 XP event), history.js (the "Bought
// now" row flag) and stats.js (the instant purchase mark). All derived from data already on the phone; no deposit,
// stake, unlock, price or earned maths changed (see getItNowV210.test.js for the byte-for-byte freeze). insights.js is
// left untouched: a redeemed instant record is already out of the Insights count by its status.
// Dibs 2.1.1 adds a tiny optical nudge for two logos (brands.js: valorant and xbox carry a `nudge`, read by BrandLogo):
// display only, it moves a glyph a pixel inside its plate and touches no slug, price, region or money logic.
// Dibs 2.1.3 (faster startup) keeps Home from waiting on any Render server: api.js gets a read-only warmServer() (a
// light /api/health, no money call), fiatValue.js a pure chooseFiat() (the $ line falls back to the last saved rate),
// diagnostics.js a numbers-only Startup block, and the new startup.js (timing marks) and freshStart.js (the pure
// chainReady gate) are display/support only. No deposit, stake, unlock, price or earned maths changed.
// The catalogue now loads after Home is fresh (2.1.3): catalog.js adds a subscribe/notify signal (no change to what
// loadCatalog fetches or how availability is judged) and the new useCatalog.js is a render hook (useCatalogReady).
// Dibs 2.1.4 (the splash stays long enough to be seen): splashTiming.js raises the splash's minimum from 800 ms to 2 s
// with normal motion (the 800 ms floor stays under reduced motion). Pure timing for the launch screen; no money logic.
// Dibs 2.1.5 (real-shares): share XP and the Spread the word badge are recorded only when a share really completed
// (navigator.share resolved), so badges.js shareEarns drops the 'fallback' case. XP gating only; no deposit, stake,
// unlock, price or earned maths changed (the badge-earning rules are frozen by collectionV202 and momentsV227a).
// Dibs 2.1.8 (change-pool): the Change button stopped showing because the validators service marked every pool's
// score.dataStatus 'stale', and pickable() dropped all of them, leaving only the default (pools.length < 2). pools.js
// now reads a per-pool status (poolStatuses, no dataStatus gate) and poolsApi.js resolves to the five pools even when
// the service is down, so the list and the Change button always work. Pool list and status only; no stake, unlock,
// price or earned maths changed (the switch money logic in switchFlow.js / poolSwitch.js stays frozen, see getItNowV210).
// Dibs 2.1.12 (holiday touch): holiday.js (pure date windows) and holidayState.js (the display gates) are display-only,
// off by date with no release. No deposit, stake, unlock, price or earned maths changed.
// Dibs 2.1.13 (Sold out for now + Notify me): the new watch.js is the phone-only "Notify me when it's back" list and
// its back-in-stock diff (localStorage only, never sent anywhere); brands.js keeps out-of-stock values and marks them
// (soldOut per region / brand) instead of hiding them; sound.js adds one chime for the Back in stock banner. Display
// only: a sold-out card is never buyable. No deposit, stake, unlock, price or earned maths changed.
// Dibs 2.1.16 (first deposit): the new firstStart.js (pure: the small-start amount, low-wallet and not-started rules)
// and fdBack.js (the coming-back line's pure decision, session latch and dibs.fd.back store, display only) are added,
// and quests.js moves a 0-NIM goal's Add quest to the front of pickDaily after the shuffle (same quest, same XP, and the
// twice-a-week cap still applies in dailyPool before the reorder). No deposit, stake, unlock, price or earned maths changed.
// Dibs 2.2 (chip in to a friend's goal): the new chipIn.js holds the chip-in rules, storage and Friends client. It adds
// one new money call (sendChipIn) and one richer chain read (readTx) to nimiq.js, both additive (the existing deposit,
// stake, unlock, pay and txOutcome calls are byte-for-byte frozen, see getItNowV210); the demo wallet (mockProvider.js)
// simulates the new call; deposit.js carries a `from` field and marks a chip-in added after a confirmed deposit; and
// dibMoments.js adds the cp_moment Dib moment. No deposit, stake, unlock, price or earned maths changed.
// Dibs 2.2.1 (resume checkout): the new orders.js keeps a locked price on the phone (dibs.orders) so leaving Redeem
// survives, and errors.js classifies one more Nimiq Pay failure (PAY_SWAP_UNAVAILABLE, the swap refusing to start).
// Both are additive: goals.js clears a stored order when its goal is gone, but no deposit, stake, unlock, price or
// earned maths changed (the money path is proven verbatim in getItNowV210).
// Dibs 2.2.2 (together, part 2: chip-in thanks): the new together.js holds the thanks rules, the received-thanks store
// and the signed thanks client; the new ringJoin.js is the pure ring-join geometry (display only). goals.js and
// deposit.js carry one more chip-in field (chipHash) onto a deposit so a thanks belongs to the right chip-in, and
// dibMoments.js adds the tg_moment Dib moment. No deposit, stake, unlock, price or earned maths changed (the money path
// stays proven verbatim in getItNowV210).
const ALLOWED = ['/i18n.js', '/poster.js', '/news.js', '/avatars.js', '/looks.js', '/friends.js', '/collection.js', '/holiday.js', '/holidayState.js',
  '/instant.js', '/goals.js', '/goalOrder.js', '/profileStats.js', '/yearRecap.js', '/boards.js', '/xp.js', '/history.js', '/stats.js',
  '/brands.js', '/api.js', '/fiatValue.js', '/diagnostics.js', '/startup.js', '/freshStart.js', '/catalog.js', '/useCatalog.js', '/splashTiming.js', '/badges.js',
  '/pools.js', '/poolsApi.js', '/watch.js', '/sound.js', '/firstStart.js', '/fdBack.js', '/quests.js',
  '/chipIn.js', '/nimiq.js', '/mockProvider.js', '/deposit.js', '/dibMoments.js',
  '/orders.js', '/errors.js', '/together.js', '/ringJoin.js']
test('no file under lib/ other than i18n.js (and the listed display-only exceptions) differs from the base commit', () => {
  const out = execSync(`git -C ${new URL('../../', SRC).pathname} diff --name-only ${BASE} -- app/src/lib`, { encoding: 'utf8' })
  const changed = out.split('\n').map((s) => s.trim()).filter(Boolean)
  const offenders = changed.filter((f) => !f.endsWith('.test.js') && !ALLOWED.some((a) => f.endsWith(a)))
  assert.deepEqual(offenders, [], `lib files changed outside i18n.js: ${offenders.join(', ')}`)
})

// The one new string, in all three languages, with no em dash and no "!".
test('keep_all_chosen exists in en, fr and es with no em dash or "!"', () => {
  const i18n = read('lib/i18n.js')
  const hits = [...i18n.matchAll(/keep_all_chosen:\s*(["'])(.*?)\1/g)].map((m) => m[2])
  assert.equal(hits.length, 3, 'keep_all_chosen is defined once per language (en, fr, es)')
  for (const v of hits) {
    assert.ok(v.includes('{n}'), `keep_all_chosen keeps its {n} placeholder: ${v}`)
    assert.ok(!v.includes('—'), `keep_all_chosen has no em dash: ${v}`)
    assert.ok(!v.includes('!'), `keep_all_chosen has no "!": ${v}`)
  }
})
