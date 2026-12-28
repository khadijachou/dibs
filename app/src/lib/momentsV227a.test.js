// Dibs 2.0 part 27a guard: five moments and sheets (the badge sheet, the gift banners sheet, the reward popup, Share
// your month and Turn on Friends) were redrawn in the 2.0 style, plus the month poster image. The restyle is display
// only, so (1) every money/state handler and disabled rule from the part 27a STEP 0 report must survive verbatim,
// (2) the month poster source must carry no address, code, email or typed name, and (3) the modules that decide WHEN a
// moment fires (badge earning, reward moments, milestones, gift reveal) must be byte-for-byte unchanged from ef8bfa0.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const SRC = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, SRC), 'utf8')
const ROOT = new URL('../../', SRC).pathname
const BASE = 'ef8bfa0' // Dibs 2.0 part 26, the base of part 27a

const BADGE = read('components/BadgeSheet.jsx')
const REWARD = read('components/RewardMoment.jsx')
const MONTH = read('components/ShareMonth.jsx')
const FRIENDS = read('components/FriendsParts.jsx')
const POSTER = read('lib/poster.js')

// (1) Every handler / disabled expression from the STEP 0 report, verbatim in the restyled source.
const EXPECT = [
  // Badge sheet: share, the claim program button and its wait-disable, and Close.
  [BADGE, 'onClick={() => shareBadge(id)}'],
  [BADGE, 'onClick={() => setClaim(true)}'],
  [BADGE, "disabled={st.state === 'wait'}"],
  [BADGE, 'onClick={onClose}'],
  [BADGE, 'onClose={() => setClaim(false)}'],
  // Reward popup: the two buttons keep their See / close handlers (which still play the one tap note once).
  [REWARD, 'onClick={see}'],
  [REWARD, 'onClick={close}'],
  [REWARD, 'ref={okRef}'],
  // Share your month: the Share button (same handler) with its busy-disable. Dibs 2.1.7 drops the share XP, so the button
  // just reads "Share" (share_plain), no +30 XP label.
  [MONTH, 'disabled={busy} onClick={doShare}'],
  [MONTH, "t('share_plain')"],
  // Turn on Friends: the name field handler, the Turn on button and its disabled rule.
  [FRIENDS, 'onChange={(e) => setName(e.target.value)}'],
  [FRIENDS, 'disabled={busy || !clean}'],
  [FRIENDS, 'onClick={submit}'],
]

test('every handler and disabled expression from the part 27a report survives verbatim', () => {
  for (const [src, expr] of EXPECT) assert.ok(src.includes(expr), `missing verbatim: ${expr}`)
})

// The share texts are unchanged: Share on X keeps badge_share, Share month keeps monthShareText (title + link, no number).
test('the moment share texts are unchanged', () => {
  assert.ok(BADGE.includes("t('badge_share')"), 'Share on X text')
  assert.ok(POSTER.includes("export const monthShareText = (monthLabel, t) => `${t('img_title')}, ${monthLabel}\\n${SITE}`"), 'month share text')
})

// (2) The month poster: neither the drawing (lib/poster.js drawMonthPoster) nor anything it is handed may carry an
// address, a code, an email or a typed goal name. The drawing only ever sees stats, the month label and brand logos.
const monthDraw = (() => {
  const a = POSTER.indexOf('export async function drawMonthPoster')
  const b = POSTER.indexOf('export const monthShareText')
  return POSTER.slice(a, b)
})()

test('the month poster drawing references no address, code, email or typed name', () => {
  for (const bad of [/\baddress\b/i, /\bemail\b/i, /walletAddress/, /\.code\b/, /itemName/, /itemLabel/, /goalName/, /\bg\.name\b/]) {
    assert.ok(!bad.test(monthDraw), `drawMonthPoster references ${bad}`)
  }
  // What it is handed from the screen is numbers, the month label and brand logos only (no name field passed through).
  assert.ok(MONTH.includes('shareMonth({ stats, monthLabel: label, logos })'), 'the screen passes stats, label and logos only')
  assert.ok(!/itemName|goalName|\.email\b/.test(MONTH), 'the screen passes no name or email to the poster')
})

// (3) The WHEN-a-moment-fires modules are byte-for-byte unchanged from the base commit (badge earning, reward moments,
// milestones, gift reveal). sha256 of the working file must equal sha256 of the file at ef8bfa0.
const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex')
const TRIGGERS = ['badges.js', 'rewardMoment.js', 'milestones.js', 'reveal.js']
// Dibs 2.1.5 (real-shares) edited one thing in badges.js: the shareEarns comment and definition (the share-result gate),
// which decides nothing about WHEN a moment fires. That block is carved out so this freeze still proves every
// moment-firing rule is byte-for-byte unchanged.
const withoutShareEarns = (s) => {
  const lines = s.split('\n')
  const start = lines.findIndex((l) => l.trim().startsWith('// Spread the word'))
  const end = lines.findIndex((l) => l.trim().startsWith('export const shareEarns'))
  if (start === -1 || end === -1 || end < start) return s
  lines.splice(start, end - start + 1)
  return lines.join('\n')
}
// Dibs 2.2 (chip in): the "Chipped in" badge is added to badges.js. It decides nothing about WHEN a moment fires (a
// chip-in's cp_moment is queued from lib/chipIn.js, not from a badge rule), so the new badge entry, its add('chipped')
// line and the chipSent parameter are carved out here, the same way the shareEarns gate is, so this freeze still proves
// every moment-firing rule is byte-for-byte unchanged.
const withoutChip = (s) => s
  .replace(/\n\s*\{ id: 'chipped',[^\n]*/, '')
  .replace(/\n\s*if \(Number\(chipSent\) > 0\) add\('chipped'\)[^\n]*/, '')
  .replace(/, chipSent = 0/g, '')
  .replace(/, chipSent\b/g, '')
const frozenTrigger = (s) => withoutChip(withoutShareEarns(s))

test('the moment trigger modules are byte-for-byte unchanged vs ef8bfa0 (apart from the 2.1.5 shareEarns gate and the 2.2 chipped badge)', () => {
  for (const f of TRIGGERS) {
    const now = read(`lib/${f}`)
    const base = execSync(`git -C ${ROOT} show ${BASE}:app/src/lib/${f}`, { encoding: 'utf8' })
    assert.equal(sha(frozenTrigger(now)), sha(frozenTrigger(base)), `lib/${f} changed since ${BASE}`)
  }
})
