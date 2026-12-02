// What's new (components/LegalText.jsx): each news_N holds one item per line ("\n"), and the page shows one bullet
// per item. The three languages must give the same number of items for every release.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeT } from './i18n.js'
import { NEWS } from './news.js'

const src = readFileSync(new URL('./i18n.js', import.meta.url), 'utf8')
const keys = [...new Set([...src.matchAll(/^ {2}(news_\d+):/gm)].map((m) => m[1]))]
const items = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }

test('every news_N exists in en, fr and es', () => {
  assert.ok(keys.length >= 7)
  for (const k of keys) {
    const count = [...src.matchAll(new RegExp(`^ {2}${k}:`, 'gm'))].length
    assert.equal(count, 3, `${k} is in ${count} languages`)
  }
})

test('every news_N has the same number of items in en, fr and es', () => {
  for (const k of keys) {
    const n = items(T.en(k)).length
    assert.ok(n >= 1, k)
    assert.equal(items(T.fr(k)).length, n, `${k} fr`)
    assert.equal(items(T.es(k)).length, n, `${k} es`)
  }
})

test('no item is empty, cut inside an abbreviation, or uses an em dash', () => {
  for (const k of keys) for (const l of ['en', 'fr', 'es']) {
    for (const it of items(T[l](k))) {
      assert.ok(it.length > 3, `${k} ${l}: "${it}"`)
      assert.ok(!/\b(EE|UU)\.$/.test(it), `${k} ${l}: cut after an abbreviation "${it}"`)
      assert.ok(!it.includes('—'), `${k} ${l}: em dash`)
    }
  }
})

// The timeline (lib/news.js NEWS, shown by components/LegalText.jsx): every block's news_N is one of the keys checked
// above, newest first, and the newest version is the app's version. Optional fields (big, sum, n, sheet) do not change it.
const timeline = NEWS.map((b) => ({ date: b.date, key: b.key, v: b.v || null }))
const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
const vNum = (v) => v.split('.').map(Number).reduce((a, n, i) => a + n * 1000 ** (2 - i), 0)

test('every What’s new block uses a checked news_N, versions newest first', () => {
  assert.ok(timeline.length >= 10)
  for (const b of timeline) assert.ok(keys.includes(b.key), `${b.key} is in the timeline but not in i18n.js`)
  const versions = timeline.filter((b) => b.v).map((b) => b.v)
  for (let i = 1; i < versions.length; i++) assert.ok(vNum(versions[i - 1]) > vNum(versions[i]), `${versions[i - 1]} before ${versions[i]}`)
  assert.equal(versions[0], pkg.version.replace(/\.0$/, ''), 'the newest block is the app version')
})

test('v1.0.5 (news_10) sits between 1.0.6 and 1.0.4, with the same items in en, fr and es', () => {
  const vs = timeline.map((b) => b.v)
  const i = vs.indexOf('1.0.5')
  assert.equal(timeline[i].key, 'news_10')
  assert.equal(vs[i - 1], '1.0.6')
  assert.equal(vs[i + 1], '1.0.4')
  for (const l of ['en', 'fr', 'es']) assert.equal(items(T[l]('news_10')).length, 2, `news_10 ${l}`)
})

test('a two-digit patch is newer: 1.0.10 after 1.0.9', () => {
  assert.ok(vNum('1.0.10') > vNum('1.0.9'))
  const vs = timeline.map((b) => b.v)
  assert.equal(vs[vs.indexOf('1.0.10') + 1], '1.0.9')
})

test('1.1.3 (news_16) comes right after 1.1.4, then 1.1.2 (news_15), 1.1.1 (news_14), 1.1.0 (shown as 1.1, like 1.0.0 as 1.0), 1.0.10', () => {
  assert.ok(vNum('1.1.3') > vNum('1.1.2') && vNum('1.1.2') > vNum('1.1.1') && vNum('1.1.1') > vNum('1.1') && vNum('1.1') > vNum('1.0.10'))
  assert.deepEqual(timeline.slice(65, 70).map((b) => b.v), ['1.1.3', '1.1.2', '1.1.1', '1.1', '1.0.10'])
  assert.deepEqual(timeline.slice(65, 69).map((b) => b.key), ['news_16', 'news_15', 'news_14', 'news_13'])
  for (const l of ['en', 'fr', 'es']) assert.equal(items(T[l]('news_16')).length, 2, `news_16 ${l}`)
  for (const l of ['en', 'fr', 'es']) assert.equal(items(T[l]('news_14')).length, 1, `news_14 ${l}`)
  for (const l of ['en', 'fr', 'es']) assert.equal(items(T[l]('news_15')).length, 2, `news_15 ${l}`)
})

test('1.1.2 is not big: no dot on More for it', () => {
  assert.ok(!NEWS.find((b) => b.v === '1.1.2').big)
})

test('the big ones are 1.6, 1.4, 1.3, 1.2, 1.1.9 and 1.1.0, and the 1.1.0 summary says 5 new brands in en, fr and es', () => {
  assert.deepEqual(NEWS.filter((b) => b.big).map((b) => b.v), ['1.6', '1.4', '1.3', '1.2', '1.1.9', '1.1'])
  const b = NEWS.find((x) => x.v === '1.1')
  // Short enough for one line on the More row at 320 px next to the "New" tag, with no ellipsis.
  const want = { en: '5 new brands', fr: '5 nouvelles marques', es: '5 marcas nuevas' }
  for (const l of ['en', 'fr', 'es']) assert.equal(T[l](b.sum, { n: b.n }), want[l], l)
})

test('1.1.0 (news_13) has one item in en, fr and es, naming the five new brands', () => {
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_13'))
    assert.equal(list.length, 1, `news_13 ${l}`)
    for (const b of ['Bolt', 'Twitch', 'H&M', 'Nike', 'Burger King']) assert.ok(list[0].includes(b), `news_13 ${l} names ${b}`)
  }
})

test('1.0.10 (news_12) has three items in en, fr and es', () => {
  for (const l of ['en', 'fr', 'es']) assert.equal(items(T[l]('news_12')).length, 3, `news_12 ${l}`)
})

test('v1.1.4 (news_17) comes right after 1.1.5 and before 1.1.3, not big, two items in en, fr and es', () => {
  assert.equal(NEWS[64].v, '1.1.4')
  assert.equal(NEWS[64].key, 'news_17')
  assert.equal(NEWS[65].v, '1.1.3')
  assert.ok(!NEWS[64].big)
  for (const l of ['en', 'fr', 'es']) assert.equal(items(T[l]('news_17')).length, 2, `news_17 ${l}`)
})

test('v1.1.5 (news_18) comes right after 1.1.6, then 1.1.4, dated 2026-11-13, not big, two items naming Profile in each language', () => {
  assert.ok(vNum('1.1.5') > vNum('1.1.4'))
  assert.equal(NEWS[63].v, '1.1.5')
  assert.equal(NEWS[63].key, 'news_18')
  assert.equal(NEWS[63].date, '2026-11-13')
  assert.ok(!NEWS[63].big)
  assert.equal(timeline[64].v, '1.1.4')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_18'))
    assert.equal(list.length, 2, `news_18 ${l}`)
    assert.ok(list[0].includes(T[l]('tab_profile')), `news_18 ${l} uses the tab name`)
  }
})

test('v1.1.6 (news_19) comes right after 1.1.7, then 1.1.5, dated 2026-11-13, not big, two items naming Profile and light mode', () => {
  assert.ok(vNum('1.1.6') > vNum('1.1.5'))
  assert.equal(NEWS[62].v, '1.1.6')
  assert.equal(NEWS[62].key, 'news_19')
  assert.equal(NEWS[62].date, '2026-11-13')
  assert.ok(!NEWS[62].big)
  assert.equal(timeline[62].v, '1.1.6')
  assert.equal(timeline[63].v, '1.1.5')
  const light = { en: 'light mode', fr: 'mode clair', es: 'modo claro' }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_19'))
    assert.equal(list.length, 2, `news_19 ${l}`)
    assert.ok(list[0].includes(T[l]('tab_profile')), `news_19 ${l} uses the tab name`)
    assert.ok(list[1].toLowerCase().includes(light[l]) && light[l].includes(T[l]('theme_light').toLowerCase()), `news_19 ${l} names light mode`)
  }
})

test('v1.1.7 (news_20) comes right after 1.1.8, then 1.1.6, dated 2026-11-13, not big, one item naming the five brands, not Flightgift', () => {
  assert.ok(vNum('1.1.7') > vNum('1.1.6'))
  assert.equal(NEWS[61].v, '1.1.7')
  assert.equal(NEWS[61].key, 'news_20')
  assert.equal(NEWS[61].date, '2026-11-13')
  assert.ok(!NEWS[61].big)
  assert.equal(timeline[61].v, '1.1.7')
  assert.equal(timeline[62].v, '1.1.6')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_20'))
    assert.equal(list.length, 1, `news_20 ${l}`)
    for (const b of ['Steam', 'Best Buy', 'Apple', 'Uber', 'Fortnite']) assert.ok(list[0].includes(b), `news_20 ${l} names ${b}`)
    assert.ok(!list[0].includes('Flightgift'), `news_20 ${l} does not name Flightgift`)
  }
})

test('v1.1.8 (news_21) comes right after 1.1.9, then 1.1.7, dated 2026-11-13, not big, two items in en, fr and es', () => {
  assert.ok(vNum('1.1.8') > vNum('1.1.7'))
  assert.equal(NEWS[60].v, '1.1.8')
  assert.equal(NEWS[60].key, 'news_21')
  assert.equal(NEWS[60].date, '2026-11-13')
  assert.ok(!NEWS[60].big, 'not big: no news dot')
  assert.equal(timeline[60].v, '1.1.8')
  assert.equal(timeline[61].v, '1.1.7')
  for (const l of ['en', 'fr', 'es']) assert.equal(items(T[l]('news_21')).length, 2, `news_21 ${l}`)
})

test('v1.1.9 (news_22) comes right after 1.1.10, then 1.1.8, dated 2026-11-13, big with a summary, one item in en, fr and es', () => {
  assert.ok(vNum('1.1.9') > vNum('1.1.8'))
  assert.equal(NEWS[59].v, '1.1.9')
  assert.equal(NEWS[59].key, 'news_22')
  assert.equal(NEWS[59].date, '2026-11-13')
  assert.equal(NEWS[59].big, true, 'big: the news dot lights up')
  assert.equal(NEWS[59].sum, 'news_sum_22')
  assert.equal(timeline[59].v, '1.1.9')
  assert.equal(timeline[60].v, '1.1.8')
  const want = { en: 'An important fix for unlocking', fr: 'Un correctif important pour le déblocage', es: 'Una corrección importante para el desbloqueo' }
  const start = { en: 'Fixed: ', fr: 'Corrigé : ', es: 'Corregido: ' }
  for (const l of ['en', 'fr', 'es']) {
    assert.equal(T[l](NEWS[59].sum, { n: NEWS[59].n }), want[l], l)
    const list = items(T[l]('news_22'))
    assert.equal(list.length, 1, `news_22 ${l}`)
    assert.ok(list[0].startsWith(start[l]), `news_22 ${l}`)
    assert.ok(!list[0].includes('!') && !list[0].includes('—'), `news_22 ${l}`)
  }
})

test('a two-digit patch is newer: 1.1.10 after 1.1.9 (numeric order, as 1.0.10 after 1.0.9)', () => {
  assert.ok(vNum('1.1.10') > vNum('1.1.9'))
  assert.ok(vNum('1.1.10') < vNum('1.2'))
  const vs = timeline.map((b) => b.v)
  assert.equal(vs[vs.indexOf('1.1.10') + 1], '1.1.9')
})

test('v1.1.10 (news_23) comes right after 1.1.11, then 1.1.9, dated 2026-11-13, not big, two items naming the Add NIM page in en, fr and es', () => {
  assert.equal(NEWS[58].v, '1.1.10')
  assert.equal(NEWS[58].key, 'news_23')
  assert.equal(NEWS[58].date, '2026-11-13')
  assert.ok(!NEWS[58].big, 'not big: no news dot')
  assert.ok(!NEWS[58].sum)
  assert.equal(timeline[58].v, '1.1.10')
  assert.equal(timeline[59].v, '1.1.9')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_23'))
    assert.equal(list.length, 2, `news_23 ${l}`)
    assert.ok(list[1].includes(T[l]('goal_add_nim')), `news_23 ${l} uses the page's name`)
    for (const it of list) assert.ok(!it.includes('!') && !it.includes('—'), `news_23 ${l}`)
  }
})

test('v1.1.11 (news_24) comes right after 1.1.12, then 1.1.10, dated 2026-11-13, not big, one item naming Dibs in numbers in en, fr and es', () => {
  assert.ok(vNum('1.1.11') > vNum('1.1.10'))
  assert.equal(NEWS[57].v, '1.1.11')
  assert.equal(NEWS[57].key, 'news_24')
  assert.equal(NEWS[57].date, '2026-11-13')
  assert.ok(!NEWS[57].big, 'not big: no news dot')
  assert.ok(!NEWS[57].sum)
  assert.equal(timeline[57].v, '1.1.11')
  assert.equal(timeline[58].v, '1.1.10')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_24'))
    assert.equal(list.length, 1, `news_24 ${l}`)
    assert.ok(list[0].includes(T[l]('numbers_title')), `news_24 ${l} uses the page's name`)
    assert.ok(!list[0].includes('!') && !list[0].includes('—'), `news_24 ${l}`)
  }
})

test('v1.1.12 (news_25) comes right after 1.1.13, then 1.1.11, dated 2026-11-13, not big, three items naming the steps, Profile, More and Rewards in en, fr and es', () => {
  assert.ok(vNum('1.1.12') > vNum('1.1.11'))
  assert.equal(NEWS[56].v, '1.1.12')
  assert.equal(NEWS[56].key, 'news_25')
  assert.equal(NEWS[56].date, '2026-11-13')
  assert.ok(!NEWS[56].big, 'not big: no news dot')
  assert.ok(!NEWS[56].sum)
  assert.equal(timeline[56].v, '1.1.12')
  assert.equal(timeline[57].v, '1.1.11')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_25'))
    assert.equal(list.length, 3, `news_25 ${l}`)
    for (const k of ['home_start_unlock', 'home_finish_unlock', 'card_get']) assert.ok(list[0].includes(T[l](k)), `news_25 ${l} names ${k}`)
    assert.ok(list[1].includes(T[l]('tab_profile')), `news_25 ${l} uses the Profile tab's name`)
    assert.ok(list[2].includes(`${T[l]('tab_more')} > ${T[l]('legal_rewards')}`), `news_25 ${l} writes the path More > Rewards`)
    for (const it of list) assert.ok(!it.includes('!') && !it.includes('—'), `news_25 ${l}`)
  }
})

test('v1.1.13 (news_26) comes right after 1.2, then 1.1.12, dated 2026-11-13, not big, two items naming More in en, fr and es', () => {
  assert.ok(vNum('1.1.13') > vNum('1.1.12'))
  assert.equal(NEWS[55].v, '1.1.13')
  assert.equal(NEWS[55].key, 'news_26')
  assert.equal(NEWS[55].date, '2026-11-13')
  assert.ok(!NEWS[55].big, 'not big: no news dot')
  assert.ok(!NEWS[55].sum)
  assert.equal(timeline[55].v, '1.1.13')
  assert.equal(timeline[56].v, '1.1.12')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_26'))
    assert.equal(list.length, 2, `news_26 ${l}`)
    assert.ok(list[1].includes(T[l]('tab_more')), `news_26 ${l} names the More tab`)
    for (const it of list) assert.ok(!it.includes('!') && !it.includes('—'), `news_26 ${l}`)
  }
})

test('v1.2 (news_27) comes right after 1.2.1, then 1.1.13, big with a summary, three items in en, fr and es', () => {
  assert.ok(vNum('1.2') > vNum('1.1.13'))
  assert.equal(NEWS[54].v, '1.2')
  assert.equal(NEWS[54].key, 'news_27')
  assert.equal(NEWS[54].date, '2026-11-14')
  assert.equal(NEWS[54].big, true, 'big: the news dot lights up')
  assert.equal(NEWS[54].sum, 'news_sum_27')
  assert.equal(timeline[54].v, '1.2')
  assert.equal(timeline[55].v, '1.1.13')
  const want = { en: 'Daily quests are here', fr: 'Les quêtes du jour sont là', es: 'Llegan las misiones diarias' }
  for (const l of ['en', 'fr', 'es']) {
    assert.equal(T[l](NEWS[54].sum, { n: NEWS[54].n }), want[l], l)
    const list = items(T[l]('news_27'))
    assert.equal(list.length, 3, `news_27 ${l}`)
    assert.ok(list[0].includes(T[l]('quests_title')), `news_27 ${l} names Quests`)
    for (const it of list) assert.ok(!it.includes('!') && !it.includes('—'), `news_27 ${l}`)
  }
})

test('v1.2.1 (news_28) comes right after 1.2.2, then 1.2, dated 2026-11-14, not big, two items in en, fr and es', () => {
  assert.ok(vNum('1.2.1') > vNum('1.2'))
  assert.equal(NEWS[53].v, '1.2.1')
  assert.equal(NEWS[53].key, 'news_28')
  assert.equal(NEWS[53].date, '2026-11-14')
  assert.ok(!NEWS[53].big, 'not big: no news dot')
  assert.ok(!NEWS[53].sum)
  assert.equal(timeline[53].v, '1.2.1')
  assert.equal(timeline[54].v, '1.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_28'))
    assert.equal(list.length, 2, `news_28 ${l}`)
    // "Dibs!" is the one allowed exclamation; no other "!" and no em dash.
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_28 ${l}`)
  }
})

test('v1.2.2 (news_29) comes right after 1.2.3, then 1.2.1, dated 2026-11-14, not big, two items in en, fr and es', () => {
  assert.ok(vNum('1.2.2') > vNum('1.2.1'))
  assert.equal(NEWS[52].v, '1.2.2')
  assert.equal(NEWS[52].key, 'news_29')
  assert.equal(NEWS[52].date, '2026-11-14')
  assert.ok(!NEWS[52].big, 'not big: someone who saw 1.2 gets no dot')
  assert.ok(!NEWS[52].sum)
  assert.equal(timeline[52].v, '1.2.2')
  assert.equal(timeline[53].v, '1.2.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_29'))
    assert.equal(list.length, 2, `news_29 ${l}`)
    // "Dibs!" is the one allowed exclamation; no other "!" and no em dash.
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_29 ${l}`)
  }
})

test('v1.2.3 (news_30) comes right after 1.2.4, then 1.2.2, dated 2026-11-14, not big, two items in en, fr and es', () => {
  assert.ok(vNum('1.2.3') > vNum('1.2.2'))
  assert.equal(NEWS[51].v, '1.2.3')
  assert.equal(NEWS[51].key, 'news_30')
  assert.equal(NEWS[51].date, '2026-11-14')
  assert.ok(!NEWS[51].big, 'not big: someone who saw 1.2 gets no dot')
  assert.ok(!NEWS[51].sum)
  assert.equal(timeline[51].v, '1.2.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_30'))
    assert.equal(list.length, 2, `news_30 ${l}`)
    // "Dibs!" is the one allowed exclamation; no other "!" and no em dash.
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_30 ${l}`)
  }
})

test('v1.2.4 (news_31) comes right after 1.2.5, then 1.2.3, dated 2026-11-14, not big, three items in en, fr and es', () => {
  assert.ok(vNum('1.2.4') > vNum('1.2.3'))
  assert.equal(NEWS[50].v, '1.2.4')
  assert.equal(NEWS[50].key, 'news_31')
  assert.equal(NEWS[50].date, '2026-11-14')
  assert.ok(!NEWS[50].big, 'not big: no news dot')
  assert.ok(!NEWS[50].sum)
  assert.equal(timeline[50].v, '1.2.4')
  assert.equal(timeline[51].v, '1.2.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_31'))
    assert.equal(list.length, 3, 'news_31 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_31 ' + l)
  }
})

test('v1.2.5 (news_32) comes right after 1.2.6, then 1.2.4, dated 2026-11-15, not big, two items in en, fr and es', () => {
  assert.ok(vNum('1.2.5') > vNum('1.2.4'))
  assert.equal(NEWS[49].v, '1.2.5')
  assert.equal(NEWS[49].key, 'news_32')
  assert.equal(NEWS[49].date, '2026-11-15')
  assert.ok(!NEWS[49].big, 'not big: no news dot')
  assert.ok(!NEWS[49].sum)
  assert.equal(timeline[49].v, '1.2.5')
  assert.equal(timeline[50].v, '1.2.4')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_32'))
    assert.equal(list.length, 2, 'news_32 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_32 ' + l)
  }
})

test('v1.2.6 (news_33) comes right after 1.2.7, then 1.2.5, dated 2026-11-15, not big, two items in en, fr and es', () => {
  assert.ok(vNum('1.2.6') > vNum('1.2.5'))
  assert.equal(NEWS[48].v, '1.2.6')
  assert.equal(NEWS[48].key, 'news_33')
  assert.equal(NEWS[48].date, '2026-11-15')
  assert.ok(!NEWS[48].big, 'not big: no news dot')
  assert.ok(!NEWS[48].sum)
  assert.equal(timeline[48].v, '1.2.6')
  assert.equal(timeline[49].v, '1.2.5')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_33'))
    assert.equal(list.length, 2, 'news_33 ' + l)
    // "Did you know?" is a question, not an exclamation: no "!" and no em dash.
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_33 ' + l)
  }
})

test('v1.2.7 (news_34) comes right after 1.2.8, then 1.2.6, dated 2026-11-15, not big, one item in en, fr and es', () => {
  assert.ok(vNum('1.2.7') > vNum('1.2.6'))
  assert.equal(NEWS[47].v, '1.2.7')
  assert.equal(NEWS[47].key, 'news_34')
  assert.equal(NEWS[47].date, '2026-11-15')
  assert.ok(!NEWS[47].big, 'not big: no news dot')
  assert.ok(!NEWS[47].sum)
  assert.equal(timeline[47].v, '1.2.7')
  assert.equal(timeline[48].v, '1.2.6')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_34'))
    assert.equal(list.length, 1, 'news_34 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_34 ' + l)
  }
})

test('v1.2.8 (news_35) comes right after 1.2.9, then 1.2.7, dated 2026-11-15, not big, one item in en, fr and es', () => {
  assert.ok(vNum('1.2.8') > vNum('1.2.7'))
  assert.equal(NEWS[46].v, '1.2.8')
  assert.equal(NEWS[46].key, 'news_35')
  assert.equal(NEWS[46].date, '2026-11-15')
  assert.ok(!NEWS[46].big, 'not big: no news dot')
  assert.ok(!NEWS[46].sum)
  assert.equal(timeline[46].v, '1.2.8')
  assert.equal(timeline[47].v, '1.2.7')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_35'))
    assert.equal(list.length, 1, 'news_35 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_35 ' + l)
  }
})

test('v1.2.9 (news_36) comes right after 1.2.10, then 1.2.8, dated 2026-11-15, not big, two items in en, fr and es', () => {
  assert.ok(vNum('1.2.9') > vNum('1.2.8'))
  assert.equal(NEWS[45].v, '1.2.9')
  assert.equal(NEWS[45].key, 'news_36')
  assert.equal(NEWS[45].date, '2026-11-15')
  assert.ok(!NEWS[45].big, 'not big: no news dot')
  assert.ok(!NEWS[45].sum)
  assert.equal(timeline[45].v, '1.2.9')
  assert.equal(timeline[46].v, '1.2.8')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_36'))
    assert.equal(list.length, 2, 'news_36 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_36 ' + l)
  }
})

test('v1.2.10 (news_37) comes right after 1.2.11, then 1.2.9, dated 2026-11-15, not big, one item in en, fr and es', () => {
  assert.ok(vNum('1.2.10') > vNum('1.2.9'))
  assert.equal(NEWS[44].v, '1.2.10')
  assert.equal(NEWS[44].key, 'news_37')
  assert.equal(NEWS[44].date, '2026-11-15')
  assert.ok(!NEWS[44].big, 'not big: no news dot')
  assert.ok(!NEWS[44].sum)
  assert.equal(timeline[44].v, '1.2.10')
  assert.equal(timeline[45].v, '1.2.9')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_37'))
    assert.equal(list.length, 1, 'news_37 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_37 ' + l)
  }
})

test('v1.2.11 (news_38) comes right after 1.3, then 1.2.10, dated 2026-11-15, not big, one item in en, fr and es', () => {
  assert.ok(vNum('1.2.11') > vNum('1.2.10'))
  assert.equal(NEWS[43].v, '1.2.11')
  assert.equal(NEWS[43].key, 'news_38')
  assert.equal(NEWS[43].date, '2026-11-15')
  assert.ok(!NEWS[43].big, 'not big: no news dot')
  assert.ok(!NEWS[43].sum)
  assert.equal(timeline[43].v, '1.2.11')
  assert.equal(timeline[44].v, '1.2.10')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_38'))
    assert.equal(list.length, 1, 'news_38 ' + l)
    // Names Savings in each language, no "!" and no em dash.
    assert.ok(list[0].includes(T[l]('tab_stake')), `news_38 ${l} names Savings`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_38 ' + l)
  }
})

test('v1.9.3 (news_81) is the newest block, index 0, dated 2026-12-02, the app version, newer than 1.9.2 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.9.3') > vNum('1.9.2')) // the third 1.9 patch sorts after the second
  assert.equal(NEWS[0].v, '1.9.3')
  assert.equal(NEWS[0].key, 'news_81')
  assert.equal(NEWS[0].date, '2026-12-02')
  assert.ok(!NEWS[0].big, 'not big: clearer switch-sheet icons light no More dot of their own')
  assert.ok(!NEWS[0].sum)
  assert.ok(!('sheet' in NEWS[0]), 'no big-update sheet for 1.9.3')
  assert.equal(timeline[0].v, '1.9.3')
  assert.equal(pkg.version, '1.9.3') // package.json keeps the full x.y.z
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_81'))
    assert.equal(list.length, 1, `news_81 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_81 ${l}`)
  }
})

test('v1.9.2 (news_80) is now index 1, dated 2026-12-02, newer than 1.9.1 (numeric), not big, no sum, a one-row sheet pointing at Savings, one item in en, fr and es', () => {
  assert.ok(vNum('1.9.2') > vNum('1.9.1')) // the second 1.9 patch sorts after the first
  assert.equal(NEWS[1].v, '1.9.2')
  assert.equal(NEWS[1].key, 'news_80')
  assert.equal(NEWS[1].date, '2026-12-02')
  assert.ok(!NEWS[1].big, 'not big: Switch pool lights no More dot of its own')
  assert.ok(!NEWS[1].sum)
  assert.ok(Array.isArray(NEWS[1].sheet) && NEWS[1].sheet.length === 1, 'the 1.9.2 big-update sheet, one row')
  assert.deepEqual(NEWS[1].sheet.map((r) => r.icon), ['tabStake'])
  assert.deepEqual(NEWS[1].sheet.map((r) => r.go || null), ['stake'])
  assert.equal(timeline[1].v, '1.9.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_80'))
    assert.equal(list.length, 1, `news_80 ${l}`)
    assert.ok(list[0].includes(T[l]('tab_stake')), `news_80 ${l} names Savings`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_80 ${l}`)
  }
})

test('v1.9.1 (news_79) is now index 1, dated 2026-12-02, newer than 1.9 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.9.1') > vNum('1.9')) // the first 1.9 patch sorts after 1.9.0
  assert.equal(NEWS[2].v, '1.9.1')
  assert.equal(NEWS[2].key, 'news_79')
  assert.equal(NEWS[2].date, '2026-12-02')
  assert.ok(!NEWS[2].big, 'not big: the first-run refresh lights no More dot of its own')
  assert.ok(!NEWS[2].sum)
  assert.ok(!('sheet' in NEWS[2]), 'no big-update sheet for 1.9.1')
  assert.equal(timeline[2].v, '1.9.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_79'))
    assert.equal(list.length, 1, `news_79 ${l}`)
    assert.ok(list[0].includes(`${T[l]('tab_more')} > ${T[l]('more_howto')}`), `news_79 ${l} writes the path More > How it works`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_79 ${l}`)
  }
})

test('v1.9 (news_78) is now index 1, dated 2026-12-02, newer than 1.8.8 (numeric), not big, no sum, a one-row sheet opening the join sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.9') > vNum('1.8.8')) // 1.9.0 sorts after the last 1.8 patch
  assert.equal(NEWS[3].v, '1.9')
  assert.equal(NEWS[3].key, 'news_78')
  assert.equal(NEWS[3].date, '2026-12-02')
  assert.ok(!NEWS[3].big, 'not big: the leaderboards offer lights no More dot of its own')
  assert.ok(!NEWS[3].sum)
  assert.ok(Array.isArray(NEWS[3].sheet) && NEWS[3].sheet.length === 1, 'the 1.9 big-update sheet, one row')
  assert.deepEqual(NEWS[3].sheet.map((r) => r.icon), ['chart'])
  assert.deepEqual(NEWS[3].sheet.map((r) => r.sheet || null), ['joinBoards']) // opens the join sheet, not a route
  assert.deepEqual(NEWS[3].sheet.map((r) => r.go || null), [null])
  assert.equal(timeline[3].v, '1.9')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_78'))
    assert.equal(list.length, 1, `news_78 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_78 ${l}`)
  }
})

test('v1.8.8 (news_77) is now index 1, dated 2026-12-02, newer than 1.8.7 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.8.8') > vNum('1.8.7')) // the eighth 1.8 patch sorts after the seventh
  assert.equal(NEWS[4].v, '1.8.8')
  assert.equal(NEWS[4].key, 'news_77')
  assert.equal(NEWS[4].date, '2026-12-02')
  assert.ok(!NEWS[4].big, 'not big: one-tap open links light no More dot of their own')
  assert.ok(!NEWS[4].sum)
  assert.ok(!('sheet' in NEWS[4]), 'no big-update sheet for 1.8.8')
  assert.equal(timeline[4].v, '1.8.8')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_77'))
    assert.equal(list.length, 1, `news_77 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_77 ${l}`)
  }
})

test('v1.8.7 (news_76) is now index 1, dated 2026-12-02, newer than 1.8.6 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.8.7') > vNum('1.8.6')) // the seventh 1.8 patch sorts after the sixth
  assert.equal(NEWS[5].v, '1.8.7')
  assert.equal(NEWS[5].key, 'news_76')
  assert.equal(NEWS[5].date, '2026-12-02')
  assert.ok(!NEWS[5].big, 'not big: the iStore logo lights no More dot of its own')
  assert.ok(!NEWS[5].sum)
  assert.ok(!('sheet' in NEWS[5]), 'no big-update sheet for 1.8.7')
  assert.equal(timeline[5].v, '1.8.7')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_76'))
    assert.equal(list.length, 1, `news_76 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_76 ${l}`)
  }
})

test('v1.8.6 (news_75) is now index 1, dated 2026-12-02, newer than 1.8.5 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.8.6') > vNum('1.8.5')) // the sixth 1.8 patch sorts after the fifth
  assert.equal(NEWS[6].v, '1.8.6')
  assert.equal(NEWS[6].key, 'news_75')
  assert.equal(NEWS[6].date, '2026-12-02')
  assert.ok(!NEWS[6].big, 'not big: the Mobile Legends logo lights no More dot of its own')
  assert.ok(!NEWS[6].sum)
  assert.ok(!('sheet' in NEWS[6]), 'no big-update sheet for 1.8.6')
  assert.equal(timeline[6].v, '1.8.6')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_75'))
    assert.equal(list.length, 1, `news_75 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_75 ${l}`)
  }
})

test('v1.8.5 (news_74) is now index 1, dated 2026-12-02, newer than 1.8.4 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.8.5') > vNum('1.8.4')) // the fifth 1.8 patch sorts after the fourth
  assert.equal(NEWS[7].v, '1.8.5')
  assert.equal(NEWS[7].key, 'news_74')
  assert.equal(NEWS[7].date, '2026-12-02')
  assert.ok(!NEWS[7].big, 'not big: pictures and logos light no More dot of their own')
  assert.ok(!NEWS[7].sum)
  assert.ok(!('sheet' in NEWS[7]), 'no big-update sheet for 1.8.5')
  assert.equal(timeline[7].v, '1.8.5')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_74'))
    assert.equal(list.length, 1, `news_74 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_74 ${l}`)
  }
})

test('v1.8.4 (news_73) is now index 1, dated 2026-12-02, newer than 1.8.3 (numeric), not big, no sum, a one-row sheet pointing at the catalog, one item in en, fr and es', () => {
  assert.ok(vNum('1.8.4') > vNum('1.8.3')) // the fourth 1.8 patch sorts after the third
  assert.equal(NEWS[8].v, '1.8.4')
  assert.equal(NEWS[8].key, 'news_73')
  assert.equal(NEWS[8].date, '2026-12-02')
  assert.ok(!NEWS[8].big, 'not big: 15 new brands light no More dot of their own')
  assert.ok(!NEWS[8].sum)
  assert.ok(Array.isArray(NEWS[8].sheet) && NEWS[8].sheet.length === 1, 'the 1.8.4 big-update sheet, one row')
  assert.deepEqual(NEWS[8].sheet.map((r) => r.icon), ['bag'])
  assert.deepEqual(NEWS[8].sheet.map((r) => r.go || null), ['catalog'])
  assert.equal(timeline[8].v, '1.8.4')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_73'))
    assert.equal(list.length, 1, `news_73 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_73 ${l}`)
  }
})

test('v1.8.3 (news_72) is now index 1, dated 2026-11-27, newer than 1.8.2 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.8.3') > vNum('1.8.2')) // the third 1.8 patch sorts after the second
  assert.equal(NEWS[9].v, '1.8.3')
  assert.equal(NEWS[9].key, 'news_72')
  assert.equal(NEWS[9].date, '2026-11-27')
  assert.ok(!NEWS[9].big, 'not big: shorter, translated plan labels light no More dot of their own')
  assert.ok(!NEWS[9].sum)
  assert.ok(!('sheet' in NEWS[9]), 'no big-update sheet for 1.8.3')
  assert.equal(timeline[9].v, '1.8.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_72'))
    assert.equal(list.length, 1, `news_72 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_72 ${l}`)
  }
})

test('v1.8.2 (news_71) is now index 1, dated 2026-11-27, newer than 1.8.1 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.8.2') > vNum('1.8.1')) // the second 1.8 patch sorts after the first
  assert.equal(NEWS[10].v, '1.8.2')
  assert.equal(NEWS[10].key, 'news_71')
  assert.equal(NEWS[10].date, '2026-11-27')
  assert.ok(!NEWS[10].big, 'not big: brand colours for the AI & Tools cards light no More dot of their own')
  assert.ok(!NEWS[10].sum)
  assert.ok(!('sheet' in NEWS[10]), 'no big-update sheet for 1.8.2')
  assert.equal(timeline[10].v, '1.8.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_71'))
    assert.equal(list.length, 1, `news_71 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_71 ${l}`)
  }
})

test('v1.8.1 (news_70) is now index 1, dated 2026-11-27, newer than 1.8 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.8.1') > vNum('1.8')) // the first 1.8 patch sorts after 1.8.0
  assert.equal(NEWS[11].v, '1.8.1')
  assert.equal(NEWS[11].key, 'news_70')
  assert.equal(NEWS[11].date, '2026-11-27')
  assert.ok(!NEWS[11].big, 'not big: slides, logos and a rename light no More dot of their own')
  assert.ok(!NEWS[11].sum)
  assert.ok(!('sheet' in NEWS[11]), 'no big-update sheet for 1.8.1')
  assert.equal(timeline[11].v, '1.8.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_70'))
    assert.equal(list.length, 1, `news_70 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_70 ${l}`)
  }
})

test('v1.8 (news_69) is now index 1, dated 2026-11-27, the app version before this (1.8.0 shown as 1.8), newer than 1.7.12 (numeric), not big, no sum, a one-row sheet pointing at the catalog, one item in en, fr and es', () => {
  assert.ok(vNum('1.8') > vNum('1.7.12')) // 1.8.0 sorts after the last 1.7 patch
  assert.equal(NEWS[12].v, '1.8')
  assert.equal(NEWS[12].key, 'news_69')
  assert.equal(NEWS[12].date, '2026-11-27')
  assert.ok(!NEWS[12].big, 'not big: a new category lights no More dot of its own')
  assert.ok(!NEWS[12].sum)
  assert.ok(Array.isArray(NEWS[12].sheet) && NEWS[12].sheet.length === 1, 'the 1.8 big-update sheet, one row')
  assert.deepEqual(NEWS[12].sheet.map((r) => r.icon), ['bag'])
  assert.deepEqual(NEWS[12].sheet.map((r) => r.go || null), ['catalog'])
  assert.equal(timeline[12].v, '1.8')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_69'))
    assert.equal(list.length, 1, `news_69 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_69 ${l}`)
  }
})

test('v1.7.12 (news_68) is now index 1, dated 2026-11-27, newer than 1.7.11 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.7.12') > vNum('1.7.11')) // two-digit patch: numeric, not string compare
  assert.equal(NEWS[13].v, '1.7.12')
  assert.equal(NEWS[13].key, 'news_68')
  assert.equal(NEWS[13].date, '2026-11-27')
  assert.ok(!NEWS[13].big, 'not big: the Global-by-level change lights no More dot of its own')
  assert.ok(!NEWS[13].sum)
  assert.ok(!('sheet' in NEWS[13]), 'no big-update sheet for 1.7.12')
  assert.equal(timeline[13].v, '1.7.12')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_68'))
    assert.equal(list.length, 1, `news_68 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_68 ${l}`)
  }
})

test('v1.7.11 (news_67) is now index 1, dated 2026-11-27, not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.7.11') > vNum('1.7.10')) // two-digit patch: numeric, not string compare
  assert.equal(NEWS[14].v, '1.7.11')
  assert.equal(NEWS[14].key, 'news_67')
  assert.equal(NEWS[14].date, '2026-11-27')
  assert.ok(!NEWS[14].big, 'not big: linking a second address lights no More dot of its own')
  assert.ok(!NEWS[14].sum)
  assert.ok(!('sheet' in NEWS[14]), 'no big-update sheet for 1.7.11')
  assert.equal(timeline[14].v, '1.7.11')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_67'))
    assert.equal(list.length, 1, `news_67 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_67 ${l}`)
  }
})

test('v1.7.10 (news_66) is now index 1, dated 2026-11-27, not big, no sum, no sheet, two items in en, fr and es', () => {
  assert.ok(vNum('1.7.10') > vNum('1.7.9')) // two-digit patch: numeric, not string compare
  assert.equal(NEWS[15].v, '1.7.10')
  assert.equal(NEWS[15].key, 'news_66')
  assert.equal(NEWS[15].date, '2026-11-27')
  assert.ok(!NEWS[15].big, 'not big: the leaderboard change lights no More dot of its own')
  assert.ok(!NEWS[15].sum)
  assert.ok(!('sheet' in NEWS[15]), 'no big-update sheet for 1.7.10')
  assert.equal(timeline[15].v, '1.7.10')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_66'))
    assert.equal(list.length, 2, `news_66 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_66 ${l}`)
  }
})

test('v1.7.9 (news_65) is now index 1, dated 2026-11-27, not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.7.9') > vNum('1.7.8'))
  assert.equal(NEWS[16].v, '1.7.9')
  assert.equal(NEWS[16].key, 'news_65')
  assert.equal(NEWS[16].date, '2026-11-27')
  assert.ok(!NEWS[16].big, 'not big: a leaderboard tie fix lights no More dot of its own')
  assert.ok(!NEWS[16].sum)
  assert.ok(!('sheet' in NEWS[16]), 'no big-update sheet for 1.7.9')
  assert.equal(timeline[16].v, '1.7.9')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_65'))
    assert.equal(list.length, 1, `news_65 ${l}`)
    assert.ok(list[0].includes(T[l]('board_title')), `news_65 ${l} names Leaderboards`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_65 ${l}`)
  }
})

test('v1.7.8 (news_64) is now index 1, dated 2026-11-23, not big, no sum, no sheet, three items in en, fr and es', () => {
  assert.ok(vNum('1.7.8') > vNum('1.7.7'))
  assert.equal(NEWS[17].v, '1.7.8')
  assert.equal(NEWS[17].key, 'news_64')
  assert.equal(NEWS[17].date, '2026-11-23')
  assert.ok(!NEWS[17].big, 'not big: three small display fixes light no More dot of their own')
  assert.ok(!NEWS[17].sum)
  assert.ok(!('sheet' in NEWS[17]), 'no big-update sheet for 1.7.8')
  assert.equal(timeline[17].v, '1.7.8')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_64'))
    assert.equal(list.length, 3, `news_64 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_64 ${l}`)
  }
})

test('v1.7.7 (news_63) is now index 1, dated 2026-11-22, not big, no sum, carries a two-row sheet (eye to profile, sparkle), four items in en, fr and es', () => {
  assert.ok(vNum('1.7.7') > vNum('1.7.6'))
  assert.equal(NEWS[18].v, '1.7.7')
  assert.equal(NEWS[18].key, 'news_63')
  assert.equal(NEWS[18].date, '2026-11-22')
  assert.ok(!NEWS[18].big, 'not big: the View as pill, the frame sweep and Citrus light no More dot of their own')
  assert.ok(!NEWS[18].sum)
  assert.ok(Array.isArray(NEWS[18].sheet) && NEWS[18].sheet.length === 2, 'the 1.7.7 big-update sheet, two rows')
  assert.deepEqual(NEWS[18].sheet.map((r) => r.icon), ['eye', 'sparkle'])
  assert.deepEqual(NEWS[18].sheet.map((r) => r.go || null), ['profile', null])
  assert.equal(timeline[18].v, '1.7.7')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_63'))
    assert.equal(list.length, 4, `news_63 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_63 ${l}`)
  }
})

test('v1.7.6 (news_62) is now index 1, dated 2026-11-22, not big, no sum, no sheet (an improvement), two items in en, fr and es', () => {
  assert.ok(vNum('1.7.6') > vNum('1.7.5'))
  assert.equal(NEWS[19].v, '1.7.6')
  assert.equal(NEWS[19].key, 'news_62')
  assert.equal(NEWS[19].date, '2026-11-22')
  assert.ok(!NEWS[19].big, 'not big: a gift value and gift totals light no More dot of their own')
  assert.ok(!NEWS[19].sum)
  assert.ok(!('sheet' in NEWS[19]), 'no big-update sheet for 1.7.6')
  assert.equal(timeline[19].v, '1.7.6')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_62'))
    assert.equal(list.length, 2, `news_62 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_62 ${l}`)
  }
})

test('v1.7.5 (news_61) is now index 1, dated 2026-11-22, not big, no sum, no sheet (a look change), one item in en, fr and es', () => {
  assert.ok(vNum('1.7.5') > vNum('1.7.4'))
  assert.equal(NEWS[20].v, '1.7.5')
  assert.equal(NEWS[20].key, 'news_61')
  assert.equal(NEWS[20].date, '2026-11-22')
  assert.ok(!NEWS[20].big, 'not big: brand photos on the cards light no More dot of their own')
  assert.ok(!NEWS[20].sum)
  assert.ok(!('sheet' in NEWS[20]), 'no big-update sheet for 1.7.5')
  assert.equal(timeline[20].v, '1.7.5')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_61'))
    assert.equal(list.length, 1, `news_61 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_61 ${l}`)
  }
})

test('v1.7.4 (news_60) is now index 1, dated 2026-11-22, not big, no sum, carries a one-row sheet (gift), one item in en, fr and es', () => {
  assert.ok(vNum('1.7.4') > vNum('1.7.3'))
  assert.equal(NEWS[21].v, '1.7.4')
  assert.equal(NEWS[21].key, 'news_60')
  assert.equal(NEWS[21].date, '2026-11-22')
  assert.ok(!NEWS[21].big, 'not big: gifting your own goal lights no More dot of its own')
  assert.ok(!NEWS[21].sum)
  assert.ok(Array.isArray(NEWS[21].sheet) && NEWS[21].sheet.length === 1, 'the 1.7.4 big-update sheet, one row')
  assert.deepEqual(NEWS[21].sheet.map((r) => r.icon), ['gift'])
  assert.deepEqual(NEWS[21].sheet.map((r) => r.go || null), [null])
  assert.equal(timeline[21].v, '1.7.4')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_60'))
    assert.equal(list.length, 1, `news_60 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_60 ${l}`)
  }
})

test('v1.7.3 (news_59) is now index 1, dated 2026-11-21, not big, no sum, carries a one-row sheet (shield), one item in en, fr and es', () => {
  assert.ok(vNum('1.7.3') > vNum('1.7.2'))
  assert.equal(NEWS[22].v, '1.7.3')
  assert.equal(NEWS[22].key, 'news_59')
  assert.equal(NEWS[22].date, '2026-11-21')
  assert.ok(!NEWS[22].big, 'not big: sending a code in Dibs lights no More dot of its own')
  assert.ok(!NEWS[22].sum)
  assert.ok(Array.isArray(NEWS[22].sheet) && NEWS[22].sheet.length === 1, 'the 1.7.3 big-update sheet, one row')
  assert.deepEqual(NEWS[22].sheet.map((r) => r.icon), ['shield'])
  assert.deepEqual(NEWS[22].sheet.map((r) => r.go || null), [null])
  assert.equal(timeline[22].v, '1.7.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_59'))
    assert.equal(list.length, 1, `news_59 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_59 ${l}`)
  }
})

test('v1.7.2 (news_58) is now index 1, dated 2026-11-21, not big, no sum, carries a two-row sheet (gift, sparkle), two items in en, fr and es', () => {
  assert.ok(vNum('1.7.2') > vNum('1.7.1'))
  assert.equal(NEWS[23].v, '1.7.2')
  assert.equal(NEWS[23].key, 'news_58')
  assert.equal(NEWS[23].date, '2026-11-21')
  assert.ok(!NEWS[23].big, 'not big: the gift reveal and level banners light no More dot of their own')
  assert.ok(!NEWS[23].sum)
  assert.ok(Array.isArray(NEWS[23].sheet) && NEWS[23].sheet.length === 2, 'the 1.7.2 big-update sheet, two rows')
  assert.deepEqual(NEWS[23].sheet.map((r) => r.icon), ['gift', 'sparkle'])
  assert.deepEqual(NEWS[23].sheet.map((r) => r.go || null), [null, 'profile'])
  assert.equal(timeline[23].v, '1.7.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_58'))
    assert.equal(list.length, 2, `news_58 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_58 ${l}`)
  }
})

test('v1.7.1 (news_57) is now index 1, dated 2026-11-21, not big, no sum, carries a two-row sheet (gift, profile), two items in en, fr and es', () => {
  assert.ok(vNum('1.7.1') > vNum('1.7'))
  assert.equal(NEWS[24].v, '1.7.1')
  assert.equal(NEWS[24].key, 'news_57')
  assert.equal(NEWS[24].date, '2026-11-21')
  assert.ok(!NEWS[24].big, 'not big: the gift message and profile update lights no More dot of its own')
  assert.ok(!NEWS[24].sum)
  assert.ok(Array.isArray(NEWS[24].sheet) && NEWS[24].sheet.length === 2, 'the 1.7.1 big-update sheet, two rows')
  assert.deepEqual(NEWS[24].sheet.map((r) => r.icon), ['gift', 'tabProfile'])
  assert.deepEqual(NEWS[24].sheet.map((r) => r.go || null), [null, 'profile'])
  assert.equal(timeline[24].v, '1.7.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_57'))
    assert.equal(list.length, 2, `news_57 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_57 ${l}`)
  }
})

test('v1.7 (news_56) is now index 2, dated 2026-11-21, not big, no sum, carries a one-row sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.7') > vNum('1.6.3'))
  assert.equal(NEWS[25].v, '1.7')
  assert.equal(NEWS[25].key, 'news_56')
  assert.equal(NEWS[25].date, '2026-11-21')
  assert.ok(!NEWS[25].big, 'not big: the leaderboards update lights no More dot of its own')
  assert.ok(!NEWS[25].sum)
  assert.ok(Array.isArray(NEWS[25].sheet) && NEWS[25].sheet.length === 1, 'the 1.7 big-update sheet, one row')
  assert.deepEqual(NEWS[25].sheet.map((r) => r.icon), ['chart'])
  assert.deepEqual(NEWS[25].sheet.map((r) => r.go || null), ['profile'])
  assert.equal(timeline[25].v, '1.7')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_56'))
    assert.equal(list.length, 1, `news_56 ${l}`)
    assert.ok(list[0].includes(T[l]('board_title')), `news_56 ${l} names Leaderboards`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_56 ${l}`)
  }
})

test('v1.6.3 (news_55) is now index 1, dated 2026-11-21, not big, no sum, no sheet, four items in en, fr and es', () => {
  assert.ok(vNum('1.6.3') > vNum('1.6.2'))
  assert.equal(NEWS[26].v, '1.6.3')
  assert.equal(NEWS[26].key, 'news_55')
  assert.equal(NEWS[26].date, '2026-11-21')
  assert.ok(!NEWS[26].big, 'not big: the small fixes get no dot of their own')
  assert.ok(!NEWS[26].sum)
  assert.ok(!('sheet' in NEWS[26]), 'no big-update sheet for 1.6.3')
  assert.equal(timeline[26].v, '1.6.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_55'))
    assert.equal(list.length, 4, `news_55 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_55 ${l}`)
  }
})

test('v1.6.2 (news_54) is now index 1, dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  assert.ok(vNum('1.6.2') > vNum('1.6.1'))
  assert.equal(NEWS[27].v, '1.6.2')
  assert.equal(NEWS[27].key, 'news_54')
  assert.equal(NEWS[27].date, '2026-11-21')
  assert.ok(!NEWS[27].big, 'not big: the release notes get no dot of their own')
  assert.ok(!NEWS[27].sum)
  assert.ok(!('sheet' in NEWS[27]), 'no big-update sheet of its own for 1.6.2')
  assert.equal(timeline[27].v, '1.6.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_54'))
    assert.equal(list.length, 3, `news_54 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_54 ${l}`)
  }
})

test('v1.6.1 (news_53) is now index 1, dated 2026-11-21, not big, no sum, no sheet, one item naming the Electronics brands and Bolt in en, fr and es', () => {
  assert.ok(vNum('1.6.1') > vNum('1.6'))
  assert.equal(NEWS[28].v, '1.6.1')
  assert.equal(NEWS[28].key, 'news_53')
  assert.equal(NEWS[28].date, '2026-11-21')
  assert.ok(!NEWS[28].big, 'not big: new Home pictures get no dot')
  assert.ok(!NEWS[28].sum)
  assert.ok(!('sheet' in NEWS[28]), 'no big-update sheet for 1.6.1')
  assert.equal(timeline[28].v, '1.6.1')
  const names = { en: 'Electronics', fr: 'électronique', es: 'electrónica' }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_53'))
    assert.equal(list.length, 1, `news_53 ${l}`)
    assert.ok(list[0].includes(names[l]), `news_53 ${l} names Electronics`)
    assert.ok(list[0].includes('Bolt'), `news_53 ${l} names Bolt`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_53 ${l}`)
  }
})

test('v1.6 (news_52) is now index 2, dated 2026-11-21, carries the big-update sheet (v1.6.2), one item naming Electronics in en, fr and es', () => {
  assert.ok(vNum('1.6') > vNum('1.5.2'))
  assert.equal(NEWS[29].v, '1.6')
  assert.equal(NEWS[29].key, 'news_52')
  assert.equal(NEWS[29].date, '2026-11-21')
  // v1.6.2: the sheet that never showed for 1.5 or 1.6 is put here, so the More dot (big) and the summary come with it.
  assert.equal(NEWS[29].big, true, 'big: the news dot lights up')
  assert.equal(NEWS[29].sum, 'news_sum_52')
  assert.ok(Array.isArray(NEWS[29].sheet) && NEWS[29].sheet.length === 3, 'the 1.6 big-update sheet, three rows')
  assert.equal(timeline[29].v, '1.6')
  const summ = { en: 'Electronics, numbers about NIM and your choice of pool.', fr: 'Électronique, chiffres du NIM et choix du pool.', es: 'Electrónica, números sobre NIM y elección de pool.' }
  for (const l of ['en', 'fr', 'es']) assert.equal(T[l](NEWS[29].sum), summ[l], `news_sum_52 ${l}`)
  const names = { en: 'Electronics', fr: 'Électronique', es: 'Electrónica' }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_52'))
    assert.equal(list.length, 1, `news_52 ${l}`)
    assert.ok(list[0].includes(names[l]), `news_52 ${l} names Electronics`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_52 ${l}`)
  }
})

test('v1.5.2 (news_51) is now index 1, dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  assert.ok(vNum('1.5.2') > vNum('1.5.1'))
  assert.equal(NEWS[30].v, '1.5.2')
  assert.equal(NEWS[30].key, 'news_51')
  assert.equal(NEWS[30].date, '2026-11-21')
  assert.ok(!NEWS[30].big, 'not big: small display fixes get no dot')
  assert.ok(!NEWS[30].sum)
  assert.ok(!('sheet' in NEWS[30]), 'no big-update sheet for 1.5.2')
  assert.equal(timeline[30].v, '1.5.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_51'))
    assert.equal(list.length, 3, `news_51 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_51 ${l}`)
  }
})

test('v1.5.1 (news_50) is now index 1, dated 2026-11-21, not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.5.1') > vNum('1.5'))
  assert.equal(NEWS[31].v, '1.5.1')
  assert.equal(NEWS[31].key, 'news_50')
  assert.equal(NEWS[31].date, '2026-11-21')
  assert.ok(!NEWS[31].big, 'not big: a display-only tweak gets no dot')
  assert.ok(!NEWS[31].sum)
  assert.ok(!('sheet' in NEWS[31]), 'no big-update sheet for 1.5.1')
  assert.equal(timeline[31].v, '1.5.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_50'))
    assert.equal(list.length, 1, `news_50 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_50 ${l}`)
  }
})

test('v1.5 (news_49) is now index 1, dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  assert.ok(vNum('1.5') > vNum('1.4.4'))
  assert.equal(NEWS[32].v, '1.5')
  assert.equal(NEWS[32].key, 'news_49')
  assert.equal(NEWS[32].date, '2026-11-21')
  assert.ok(!NEWS[32].big, 'not big: only new users see the picker, people who already stake get nothing to tap')
  assert.ok(!NEWS[32].sum)
  assert.ok(!('sheet' in NEWS[32]), 'no big-update sheet for 1.5')
  assert.equal(timeline[32].v, '1.5')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_49'))
    assert.equal(list.length, 3, `news_49 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_49 ${l}`)
  }
})

test('v1.4.4 (news_48) is now index 1, dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  assert.ok(vNum('1.4.4') > vNum('1.4.3'))
  assert.equal(NEWS[33].v, '1.4.4')
  assert.equal(NEWS[33].key, 'news_48')
  assert.equal(NEWS[33].date, '2026-11-21')
  assert.ok(!NEWS[33].big, 'not big: a small release gets no dot')
  assert.ok(!NEWS[33].sum)
  assert.ok(!('sheet' in NEWS[33]), 'no big-update sheet for 1.4.4')
  assert.equal(timeline[33].v, '1.4.4')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_48'))
    assert.equal(list.length, 3, `news_48 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_48 ${l}`)
  }
})

test('v1.4.3 (news_47) is now index 1, dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  assert.ok(vNum('1.4.3') > vNum('1.4.2'))
  assert.equal(NEWS[34].v, '1.4.3')
  assert.equal(NEWS[34].key, 'news_47')
  assert.equal(NEWS[34].date, '2026-11-21')
  assert.ok(!NEWS[34].big, 'not big: a small release gets no dot')
  assert.ok(!NEWS[34].sum)
  assert.ok(!('sheet' in NEWS[34]), 'no big-update sheet for 1.4.3')
  assert.equal(timeline[34].v, '1.4.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_47'))
    assert.equal(list.length, 3, `news_47 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_47 ${l}`)
  }
})

test('v1.4.2 (news_46) is now index 2, dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  assert.ok(vNum('1.4.2') > vNum('1.4.1'))
  assert.equal(NEWS[35].v, '1.4.2')
  assert.equal(NEWS[35].key, 'news_46')
  assert.equal(NEWS[35].date, '2026-11-21')
  assert.ok(!NEWS[35].big, 'not big: someone who already saw 1.4 gets no dot')
  assert.ok(!NEWS[35].sum)
  assert.ok(!('sheet' in NEWS[35]), 'no big-update sheet for 1.4.2')
  assert.equal(timeline[35].v, '1.4.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_46'))
    assert.equal(list.length, 3, `news_46 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_46 ${l}`)
  }
})

test('v1.4.1 (news_45) comes right after 1.4.2, index 3, dated 2026-11-21, not big, no sum, no sheet, four items in en, fr and es', () => {
  assert.ok(vNum('1.4.1') > vNum('1.4'))
  assert.equal(NEWS[36].v, '1.4.1')
  assert.equal(NEWS[36].key, 'news_45')
  assert.equal(NEWS[36].date, '2026-11-21')
  assert.ok(!NEWS[36].big, 'not big: someone who already saw 1.4 gets no dot')
  assert.ok(!NEWS[36].sum)
  assert.ok(!('sheet' in NEWS[36]), 'no big-update sheet for 1.4.1')
  assert.equal(timeline[36].v, '1.4.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_45'))
    assert.equal(list.length, 4, `news_45 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_45 ${l}`)
  }
})

test('v1.4 (news_44) comes right after 1.4.1, index 4, dated 2026-11-20, big with a summary and a sheet, four items in en, fr and es', () => {
  assert.ok(vNum('1.4') > vNum('1.3.4'))
  assert.equal(NEWS[37].v, '1.4')
  assert.equal(NEWS[37].key, 'news_44')
  assert.equal(NEWS[37].date, '2026-11-20')
  assert.equal(NEWS[37].big, true, 'big: the news dot lights up')
  assert.equal(NEWS[37].sum, 'news_sum_44')
  assert.equal(timeline[37].v, '1.4')
  const want = { en: 'Friends, a wishlist, and you choose what they see.', fr: 'Les amis, une liste de souhaits, et vous choisissez ce qu’ils voient.', es: 'Amigos, una lista de deseos, y tú eliges lo que ven.' }
  for (const l of ['en', 'fr', 'es']) {
    assert.equal(T[l](NEWS[37].sum, { n: NEWS[37].n }), want[l], l)
    const list = items(T[l]('news_44'))
    assert.equal(list.length, 4, `news_44 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_44 ${l}`)
  }
})

test('v1.3.4 (news_43) comes right after 1.4, index 5, dated 2026-11-20, not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.3.4') > vNum('1.3.3'))
  assert.equal(NEWS[38].v, '1.3.4')
  assert.equal(NEWS[38].key, 'news_43')
  assert.equal(NEWS[38].date, '2026-11-20')
  assert.ok(!NEWS[38].big, 'not big: someone who already saw 1.3 gets no dot')
  assert.ok(!NEWS[38].sum)
  assert.ok(!('sheet' in NEWS[38]), 'no big-update sheet for 1.3.4')
  assert.equal(timeline[38].v, '1.3.4')
  assert.equal(timeline[39].v, '1.3.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_43'))
    assert.equal(list.length, 1, `news_43 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_43 ${l}`)
  }
})

test('v1.3.3 (news_42) comes right after 1.3.4, index 1, dated 2026-11-20, not big, no sum, no sheet, one item in en, fr and es', () => {
  assert.ok(vNum('1.3.3') > vNum('1.3.2'))
  assert.equal(NEWS[39].v, '1.3.3')
  assert.equal(NEWS[39].key, 'news_42')
  assert.equal(NEWS[39].date, '2026-11-20')
  assert.ok(!NEWS[39].big, 'not big: someone who already saw 1.3 gets no dot')
  assert.ok(!NEWS[39].sum)
  assert.ok(!('sheet' in NEWS[39]), 'no big-update sheet for 1.3.3')
  assert.equal(timeline[39].v, '1.3.3')
  assert.equal(timeline[40].v, '1.3.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_42'))
    assert.equal(list.length, 1, `news_42 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_42 ${l}`)
  }
})

test('v1.3.2 (news_41) comes right after 1.3.3, then 1.3.1, dated 2026-11-20, not big, no sum, no sheet, two items in en, fr and es', () => {
  assert.ok(vNum('1.3.2') > vNum('1.3.1'))
  assert.equal(NEWS[40].v, '1.3.2')
  assert.equal(NEWS[40].key, 'news_41')
  assert.equal(NEWS[40].date, '2026-11-20')
  assert.ok(!NEWS[40].big, 'not big: someone who already saw 1.3 gets no dot')
  assert.ok(!NEWS[40].sum)
  assert.ok(!('sheet' in NEWS[40]), 'no big-update sheet for 1.3.2')
  assert.equal(timeline[40].v, '1.3.2')
  assert.equal(timeline[41].v, '1.3.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_41'))
    assert.equal(list.length, 2, `news_41 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_41 ${l}`)
  }
})

test('v1.3.1 (news_40) comes right after 1.3.2, then 1.3, dated 2026-11-20, not big, no sum, no sheet, four items in en, fr and es', () => {
  assert.ok(vNum('1.3.1') > vNum('1.3'))
  assert.equal(NEWS[41].v, '1.3.1')
  assert.equal(NEWS[41].key, 'news_40')
  assert.equal(NEWS[41].date, '2026-11-20')
  assert.ok(!NEWS[41].big, 'not big: someone who already saw 1.3 gets no dot')
  assert.ok(!NEWS[41].sum)
  assert.ok(!('sheet' in NEWS[41]), 'no big-update sheet for 1.3.1')
  assert.equal(timeline[41].v, '1.3.1')
  assert.equal(timeline[42].v, '1.3')
  // Names Appearance, More and Savings in each language, four items, no "!" and no em dash.
  const names = { en: ['Appearance', 'More', 'Savings'], fr: ['Apparence', 'Plus', 'Épargne'], es: ['Apariencia', 'Más', 'Ahorros'] }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_40'))
    assert.equal(list.length, 4, `news_40 ${l}`)
    for (const name of names[l]) assert.ok(T[l]('news_40').includes(name), `news_40 ${l} names ${name}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_40 ${l}`)
  }
})

test('v1.3 (news_39) comes right after 1.3.1, then 1.2.11, dated 2026-11-20, big with a summary, five items in en, fr and es', () => {
  assert.ok(vNum('1.3') > vNum('1.2.11'))
  assert.equal(NEWS[42].v, '1.3')
  assert.equal(NEWS[42].key, 'news_39')
  assert.equal(NEWS[42].date, '2026-11-20')
  assert.equal(NEWS[42].big, true, 'big: the news dot lights up')
  assert.equal(NEWS[42].sum, 'news_sum_39')
  assert.equal(timeline[42].v, '1.3')
  assert.equal(timeline[43].v, '1.2.11')
  const want = { en: 'See your saving: Insights, a weekly recap and your month to share.', fr: 'Votre épargne en un coup d’œil : Statistiques, un bilan chaque semaine et votre mois à partager.', es: 'Tu ahorro de un vistazo: Estadísticas, un resumen cada semana y tu mes para compartir.' }
  for (const l of ['en', 'fr', 'es']) {
    assert.equal(T[l](NEWS[42].sum, { n: NEWS[42].n }), want[l], l)
    const list = items(T[l]('news_39'))
    assert.equal(list.length, 5, `news_39 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_39 ${l}`)
  }
})

// The big-update sheet (components/WhatsNewSheet.jsx) is driven by a release's optional `sheet` field (lib/news.js).
// Ten releases carry content: 1.8 (one row, the AI & Tools category), 1.7.7, 1.7.4, 1.7.3, 1.7.2, 1.7.1, 1.7, 1.6 (v1.6.2 catch-up), 1.4 and 1.3.
test('exactly thirteen releases carry a sheet: 1.9.2, 1.9, 1.8.4, 1.8, 1.7.7, 1.7.4, 1.7.3, 1.7.2, 1.7.1, 1.7, 1.6, 1.4 and 1.3', () => {
  const withSheet = NEWS.filter((b) => 'sheet' in b)
  assert.deepEqual(withSheet.map((b) => b.v), ['1.9.2', '1.9', '1.8.4', '1.8', '1.7.7', '1.7.4', '1.7.3', '1.7.2', '1.7.1', '1.7', '1.6', '1.4', '1.3'])
  const s192 = withSheet.find((b) => b.v === '1.9.2')
  assert.equal(s192.sheet.length, 1)
  assert.deepEqual(s192.sheet.map((r) => r.icon), ['tabStake'])
  assert.deepEqual(s192.sheet.map((r) => r.go || null), ['stake'])
  const s19 = withSheet.find((b) => b.v === '1.9')
  assert.equal(s19.sheet.length, 1)
  assert.deepEqual(s19.sheet.map((r) => r.icon), ['chart'])
  assert.deepEqual(s19.sheet.map((r) => r.sheet || null), ['joinBoards']) // opens the join sheet
  assert.deepEqual(s19.sheet.map((r) => r.go || null), [null])
  const s184 = withSheet.find((b) => b.v === '1.8.4')
  assert.equal(s184.sheet.length, 1)
  assert.deepEqual(s184.sheet.map((r) => r.icon), ['bag'])
  assert.deepEqual(s184.sheet.map((r) => r.go || null), ['catalog'])
  const s18 = withSheet.find((b) => b.v === '1.8')
  assert.equal(s18.sheet.length, 1)
  assert.deepEqual(s18.sheet.map((r) => r.icon), ['bag'])
  assert.deepEqual(s18.sheet.map((r) => r.go || null), ['catalog'])
  const s177 = withSheet.find((b) => b.v === '1.7.7')
  assert.equal(s177.sheet.length, 2)
  assert.deepEqual(s177.sheet.map((r) => r.icon), ['eye', 'sparkle'])
  assert.deepEqual(s177.sheet.map((r) => r.go || null), ['profile', null])
  const s174 = withSheet.find((b) => b.v === '1.7.4')
  assert.equal(s174.sheet.length, 1)
  assert.deepEqual(s174.sheet.map((r) => r.icon), ['gift'])
  assert.deepEqual(s174.sheet.map((r) => r.go || null), [null])
  const s173 = withSheet.find((b) => b.v === '1.7.3')
  assert.equal(s173.sheet.length, 1)
  assert.deepEqual(s173.sheet.map((r) => r.icon), ['shield'])
  assert.deepEqual(s173.sheet.map((r) => r.go || null), [null])
  const s172 = withSheet.find((b) => b.v === '1.7.2')
  assert.equal(s172.sheet.length, 2)
  assert.deepEqual(s172.sheet.map((r) => r.icon), ['gift', 'sparkle'])
  assert.deepEqual(s172.sheet.map((r) => r.go || null), [null, 'profile'])
  const s171 = withSheet.find((b) => b.v === '1.7.1')
  assert.equal(s171.sheet.length, 2)
  assert.deepEqual(s171.sheet.map((r) => r.icon), ['gift', 'tabProfile'])
  assert.deepEqual(s171.sheet.map((r) => r.go || null), [null, 'profile'])
  const s17 = withSheet.find((b) => b.v === '1.7')
  assert.equal(s17.sheet.length, 1)
  assert.deepEqual(s17.sheet.map((r) => r.icon), ['chart'])
  assert.deepEqual(s17.sheet.map((r) => r.go || null), ['profile'])
  for (const b of withSheet.filter((x) => x.v !== '1.9.2' && x.v !== '1.9' && x.v !== '1.8.4' && x.v !== '1.8' && x.v !== '1.7' && x.v !== '1.7.1' && x.v !== '1.7.2' && x.v !== '1.7.3' && x.v !== '1.7.4' && x.v !== '1.7.7')) assert.equal(b.sheet.length, 3)
  const s16 = withSheet.find((b) => b.v === '1.6')
  assert.deepEqual(s16.sheet.map((r) => r.icon), ['bag', 'bulb', 'shield'])
  assert.deepEqual(s16.sheet.map((r) => r.go || null), ['catalog', 'stake', null])
  const s14 = withSheet.find((b) => b.v === '1.4')
  assert.deepEqual(s14.sheet.map((r) => r.icon), ['users', 'eye', 'heart'])
  assert.deepEqual(s14.sheet.map((r) => r.go || null), ['profile', null, 'catalog'])
  const s13 = withSheet.find((b) => b.v === '1.3')
  assert.deepEqual(s13.sheet.map((r) => r.icon), ['chart', 'bell', 'share'])
  assert.deepEqual(s13.sheet.map((r) => r.go || null), ['insights', 'home', null])
})
