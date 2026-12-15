// More screen (screens/More.jsx): row order, the website row, and its strings. More.jsx is JSX, so it is read as text.
// Dibs 2.0 part 12: the rows are grouped into ChunkyCards (MoreRow / MoreSection), the header has no language chip.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeT } from './i18n.js'

const more = readFileSync(new URL('../screens/More.jsx', import.meta.url), 'utf8')
const ui = readFileSync(new URL('../components/ui.jsx', import.meta.url), 'utf8')
const i18n = readFileSync(new URL('./i18n.js', import.meta.url), 'utf8')
const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
const pos = (s) => { const i = more.indexOf(s); assert.ok(i >= 0, `${s} is in More.jsx`); return i }

test('the header has no language chip, and LangChip is gone (LangSwitch kept for Preferences and onboarding)', () => {
  assert.match(more, /<Header \/>/)
  assert.ok(!more.includes('langChip'), 'More no longer passes langChip')
  assert.ok(!ui.includes('LangChip') && !ui.includes('langChip'), 'the LangChip component and prop path are gone from ui.jsx')
  assert.match(ui, /export function LangSwitch/, 'LangSwitch stays')
})

test('the website row is a plain link to WEB_URL, no onClick, its own second line (web_sub)', () => {
  const m = more.match(/const WEB_URL = '([^']+)'/)
  assert.ok(m, 'WEB_URL is defined once')
  assert.equal(m[1], 'https://calldibs-ashen.vercel.app/')
  assert.equal(more.split("'https://calldibs-ashen.vercel.app/'").length, 2, 'the address is written only in WEB_URL')
  // The website MoreRow carries web_sub and href={WEB_URL} and self-closes: no onClick, Nimiq Pay opens the site directly.
  assert.match(more, /sub=\{t\('web_sub'\)\} href=\{WEB_URL\} \/>/)
  assert.ok(!more.includes('visitWeb'), 'visitWeb and its copy are gone')
  assert.ok(!more.includes('web_copied') && !i18n.includes('web_copied'), 'web_copied is gone')
  const sub = { en: 'Opens in your browser', fr: 'S’ouvre dans votre navigateur', es: 'Se abre en tu navegador' }
  for (const l of ['en', 'fr', 'es']) assert.equal(T[l]('web_sub'), sub[l], l)
})

test('v1.1.12 order: numbers, Rewards, Discover, Community, Settings, About, Need help?, then the version line', () => {
  const order = ['<NumbersCard />', "t('legal_rewards')",
    "t('more_discover')", "t('more_howto')", "t('browse_more')", "t('more_faq')",
    "t('more_community')", "t('share_row')", "t('follow_row')", "t('web_row')",
    "t('more_settings')", '<NameRow />', "t('accounts_row')", "t('prefs_row')",
    "t('more_about')", "t('legal_news')", "t('legal_privacy')", "t('legal_terms')",
    "t('help_title')", "t('help_body')", 'HELP_EMAIL}</button>', "t('legal_version'"].map(pos)
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], `row ${i} is in order`)
  assert.equal(more.split("t('legal_rewards')").length, 2, 'one Rewards row')
  assert.ok(!more.includes('more_legal') && !i18n.includes('more_legal'), 'the Legal group is gone')
})

test('the sections are ChunkyCards (MoreSection / MoreRow) with a page title in the 2.0 style', () => {
  assert.match(more, /import \{ ChunkyCard \} from '\.\.\/components\/chunky\.jsx'/)
  assert.match(more, /<h2 className="title sv-title">\{t\('tab_more'\)\}<\/h2>/)
  assert.match(more, /function MoreSection\(/)
  assert.match(more, /function MoreRow\(/)
})

test('the Rewards row is a special highlighted card, hidden once the program is over, with the end date', () => {
  assert.match(more, /\{rewardsActive\(\) && \(/)
  assert.match(more, /className="m2-card m2-reward"/)
  assert.match(more, /go\('legal', \{ page: 'rewards' \}\)/)
  assert.match(more, /t\('rw_until', \{ date: endShort\(lang\) \}\)/)
  assert.match(more, /new Date\(PROGRAM_END\)/)
  const tag = { en: 'Until Nov 30', fr: 'Jusqu’au 30 nov.', es: 'Hasta el 30 nov' }
  const fmt = (l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date('2026-11-30T23:59:59Z'))
  for (const l of ['en', 'fr', 'es']) assert.equal(T[l]('rw_until', { date: fmt(l) }), tag[l], l)
})

test('Your name is a normal row (title + the saved name as the sub), and name_device is gone from i18n', () => {
  assert.match(more, /className=\{`m2-row m2-name/)
  assert.match(more, /\{name \|\| t\('prof_add_name'\)\}/)
  assert.ok(!more.includes('name_device'))
  assert.ok(!i18n.includes('name_device'))
})

test('Catalog brand count uses _one / _other, and the X row says tap to copy (follow_row_sub, used once)', () => {
  assert.match(more, /t\(nBrands === 1 \? 'browse_more_sub_one' : 'browse_more_sub_other', \{ count: nBrands \}\)/)
  assert.equal(more.split("t('follow_row_sub')").length, 2, 'the X row only (the website row now uses web_sub)')
  assert.ok(!more.includes('web_row_sub') && !i18n.includes('web_row_sub'), 'web_row_sub is gone')
  assert.ok(!i18n.includes('browse_more_sub:'), 'the single-form browse_more_sub is gone')
  const want = {
    en: ['1 brand to choose from', '72 brands to choose from', 'Tap to copy the link'],
    fr: ['1 marque au choix', '72 marques au choix', 'Touchez pour copier le lien'],
    es: ['1 marca para elegir', '72 marcas para elegir', 'Toca para copiar el enlace'],
  }
  for (const l of ['en', 'fr', 'es']) {
    assert.equal(T[l]('browse_more_sub_one', { count: 1 }), want[l][0], l)
    assert.equal(T[l]('browse_more_sub_other', { count: 72 }), want[l][1], l)
    assert.equal(T[l]('follow_row_sub'), want[l][2], l)
  }
})

test('Privacy "On your phone" ends with the name sentence in en, fr and es', () => {
  const end = {
    en: 'Dibs never sends your name anywhere: not with usage stats, not with a purchase.',
    fr: 'Dibs n’envoie jamais votre nom nulle part : ni avec les statistiques d’utilisation, ni lors d’un achat.',
    es: 'Dibs nunca envía tu nombre a ningún lado: ni con las estadísticas de uso, ni con una compra.',
  }
  for (const l of ['en', 'fr', 'es']) assert.ok(T[l]('privacy_1b').endsWith(end[l]), l)
})
