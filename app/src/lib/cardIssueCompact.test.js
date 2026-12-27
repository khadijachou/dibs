// Compact card-issue strip on the Home goal card (Dibs 2.1.15, components/CardIssue.jsx CardIssueCompact). Display only:
// it shows only for an 'out' or 'gone' card, starts the auto-watch for 'out' exactly as CardIssue does, and opens a sheet
// with the brand logo (as sent) and the full CardIssue. The goal screen and Redeem keep the full notice. Source-level
// checks (the project has no React renderer), plus the four new strings in en / fr / es.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeT } from './i18n.js'

const SRC = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, SRC), 'utf8')
const CARDISSUE = read('components/CardIssue.jsx')
const HOME = read('screens/Home.jsx')
const GOAL = read('screens/Goal.jsx')
const REDEEM = read('screens/Redeem.jsx')
const SO = read('so.css')

// Just the CardIssueCompact body (from its export to the full CardIssue export that follows it).
const COMPACT = CARDISSUE.slice(CARDISSUE.indexOf('export function CardIssueCompact'), CARDISSUE.indexOf('export function CardIssue('))

test('CardIssueCompact exists and renders nothing unless the card is out or gone', () => {
  assert.ok(COMPACT.includes('export function CardIssueCompact({ goal, onOpen })'), 'the compact strip is exported')
  assert.match(COMPACT, /const issue = goalCardIssue\(goal\)/)
  assert.match(COMPACT, /if \(!issue\) return null/)
})

test('CardIssueCompact shows the watched, after-Stop and gone content', () => {
  assert.match(COMPACT, /const out = issue === 'out'/)
  assert.match(COMPACT, /watching = out && product \? isWatched\(product\) : false/)
  // out -> so_tag; gone -> ci_gone_short.
  assert.match(COMPACT, /out \? t\('so_tag'\) : t\('ci_gone_short'\)/)
  // out watched -> ci_watch_short, out after Stop -> ci_keep_short; gone -> ci_gone_sub.
  assert.match(COMPACT, /out \? t\(watching \? 'ci_watch_short' : 'ci_keep_short'\) : t\('ci_gone_sub'\)/)
  // bell on a watched card, info otherwise; a chevron on the right.
  assert.match(COMPACT, /name=\{watching \? 'bell' : 'info'\}/)
  assert.match(COMPACT, /name="chevron"/)
})

test('CardIssueCompact starts the auto-watch for an out card, as CardIssue does', () => {
  assert.match(COMPACT, /if \(out && product\) autoWatchGoal\(\{ goalId: goal\.id, product, label \}\)/)
})

test('Home renders the compact strip on the goal card and opens the full CardIssue in a sheet', () => {
  assert.match(HOME, /<CardIssueCompact goal=\{goal\} onOpen=\{\(\) => setIssueOpen\(true\)\} \/>/)
  const sheet = HOME.slice(HOME.indexOf('issueOpen && ('), HOME.indexOf('<div className="acts"'))
  assert.match(sheet, /<Sheet /, 'tap opens a Sheet')
  assert.match(sheet, /className="ci-sheet-logo"><BrandLogo brand=\{brand\}/, 'the sheet shows the brand logo as sent (BrandLogo)')
  assert.match(sheet, /<CardIssue goal=\{goal\} force \/>/, 'the sheet carries the full CardIssue (force)')
  assert.ok(!/<CardIssue goal=\{goal\} \/>/.test(HOME), 'the goal card no longer renders the full CardIssue directly')
})

test('the goal screen and Redeem still render the full CardIssue notice', () => {
  assert.match(GOAL, /<CardIssue goal=\{goal\} \/>/, 'Goal keeps the full notice')
  assert.match(REDEEM, /<CardIssue goal=\{goal\} force \/>/, 'Redeem keeps the full notice')
})

test('the four new strings are in en, fr and es, no em dash, no "!"', () => {
  for (const k of ['ci_watch_short', 'ci_keep_short', 'ci_gone_short', 'ci_gone_sub']) {
    for (const l of ['en', 'fr', 'es']) {
      const s = makeT(l)(k)
      assert.ok(s && s !== k, `${l} missing ${k}`)
      assert.ok(!s.includes('—'), `${k} ${l} em dash`)
      assert.ok(!s.replace(/Dibs!/g, '').includes('!'), `${k} ${l} "!"`)
    }
  }
})

test('the strip title never wraps and the 56 px sheet logo is sized, not redrawn', () => {
  assert.match(SO, /\.ci-strip-tx b \{[^}]*white-space: nowrap/, 'the title never wraps')
  assert.match(SO, /\.ci-sheet-logo \.blogo \{ width: 56px; height: 56px;/, 'the logo tile is 56 px, drawn by BrandLogo')
})
