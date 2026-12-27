// The two HTML pages: /stats (public) and /admin (the stats dashboard). /stats stays unchanged; the admin page is the
// new dashboard. The admin-page tests are static (string) checks; its low-data helpers are unit-tested in
// adminView.test.js, and its wrong-key / Friends-down behaviour is captured in the screenshot step.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adminPage, statsPage } from './pages.js'

test('pages.js gives statsPage and adminPage as non-empty strings', () => {
  for (const p of [statsPage, adminPage]) {
    assert.equal(typeof p, 'string')
    assert.ok(p.length > 1000)
    assert.ok(p.startsWith('<!doctype html>'))
    assert.ok(p.trimEnd().endsWith('</html>'))
  }
})

test('the stats page keeps the honest label and the three sentences of the note', () => {
  assert.ok(statsPage.includes('NIM deposited through Dibs'))
  assert.ok(!/NIM saved/i.test(statsPage))
  for (const s of [
    'Only phones that tapped Share stats are counted, anonymously: never a name, an email or a gift card code.',
    'A deposit counts once it is found on the Nimiq blockchain.',
    'NIM withdrawn and deposited again counts each time.',
  ]) assert.ok(statsPage.includes(s), s)
  assert.ok(statsPage.includes("fetch('/api/stats'"))
  assert.ok(statsPage.includes('setInterval(load, 60000)'))
  assert.ok(statsPage.includes('The numbers could not be loaded. Try again in a moment.'))
  assert.ok(!statsPage.includes('—'), 'no em dash')
})

test('the stats page never writes API data as HTML', () => {
  const script = statsPage.slice(statsPage.indexOf('<script>'))
  assert.ok(!script.includes('innerHTML'))
  assert.ok(!script.includes('insertAdjacentHTML'))
  assert.ok(!script.includes('document.write'))
})

test('the admin page is noindex, shows the wrong-key message, and uses no em dash', () => {
  assert.ok(adminPage.includes('<meta name="robots" content="noindex" />'))
  assert.ok(adminPage.includes('Not found. Check the key.'))
  assert.ok(adminPage.includes('dash.replaceChildren()')) // wrong key clears the dashboard, leaving only the message
  assert.ok(!adminPage.includes('—'), 'no em dash')
})

test('the admin page never writes server data as HTML and shares its helpers with the tests', () => {
  const script = adminPage.slice(adminPage.indexOf('<script>'))
  assert.ok(!script.includes('innerHTML'))
  assert.ok(!script.includes('insertAdjacentHTML'))
  assert.ok(!script.includes('document.write'))
  // the low-data helpers are injected from adminView.js (Function.toString), so the browser runs the tested code
  for (const fn of ['function deltaText', 'function pctParts', 'function funnelPct', 'function retentionCell', 'function medianDaysText']) assert.ok(script.includes(fn), fn)
})

test('the admin page legend says the sharers are a floor, without the meaningless "of {people}"', () => {
  // The page only sees people who share stats, so "36 of 36" would say nothing: the sharer count stands on its own.
  assert.ok(adminPage.includes(" people who share stats: a floor, not the full total'"))
  assert.ok(!/of ' \+ fmt\(now\.people\)/.test(adminPage), 'the "of {people}" part is gone from the legend')
})

test('the admin page shows the median in days (not Math.round) and the too-few state', () => {
  // the median is formatted with medianDaysText (one decimal under 10 days), so a sub-day value is no longer shown as 0
  assert.ok(adminPage.includes('medianDaysText(now.medianDaysToGoal)'))
  assert.ok(adminPage.includes('Too few reached goals yet'))
  assert.ok(!adminPage.includes('No goal reached yet')) // replaced by the clearer too-few wording
  assert.ok(!adminPage.includes('fmt(round(now.medianDaysToGoal))')) // the old whole-day rounding is gone
})

test('the admin page follows the Week/Month switch in its wording', () => {
  assert.ok(adminPage.includes('Weekly active'))
  assert.ok(adminPage.includes('Monthly active'))
  assert.ok(adminPage.includes("bucket === 'month' ? 'month' : 'week'"))
})

test('the admin page keeps the no-key-in-source and sessionStorage rules', () => {
  assert.ok(adminPage.includes("'dibs.adminKey'"))
  assert.ok(adminPage.includes("x-admin-key"))
  assert.ok(!/ADMIN_KEY|STATS_SALT/.test(adminPage)) // no env name or value is written into the page
})

test('v1.1.12: the live line is the dot and "Live" only, and the Follow on X button is gone', () => {
  assert.ok(statsPage.includes('<span class="live-dot" aria-hidden="true"></span><span>Live</span>'))
  for (const s of ['every minute', 'updated', 'liveText', 'x.com/calldibs_app', 'Follow @calldibs_app', '.follow']) assert.ok(!statsPage.includes(s), s)
  assert.ok(statsPage.includes('setInterval(load, 60000)'), 'still refreshed every 60 s')
})
