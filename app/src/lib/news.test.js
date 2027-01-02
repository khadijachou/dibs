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

// Look entries up by their key, and their neighbours by version, so adding a release needs one new test and no index
// shifts. entry(key) finds the block for a news_N; newer/older give the versions shown just above/below a version.
const entry = (key) => NEWS.find((b) => b.key === key)
const newer = (v) => { const i = timeline.findIndex((b) => b.v === v); return i <= 0 ? undefined : timeline[i - 1].v }
const older = (v) => { const i = timeline.findIndex((b) => b.v === v); return i < 0 ? undefined : (timeline[i + 1] || {}).v }

test('every What’s new block uses a checked news_N, versions newest first', () => {
  assert.ok(timeline.length >= 10)
  for (const b of timeline) assert.ok(keys.includes(b.key), `${b.key} is in the timeline but not in i18n.js`)
  const versions = timeline.filter((b) => b.v).map((b) => b.v)
  for (let i = 1; i < versions.length; i++) assert.ok(vNum(versions[i - 1]) > vNum(versions[i]), `${versions[i - 1]} before ${versions[i]}`)
  // The 2.2.2 block (news_121) leads the list, dated and released with the version bump. The newest block at or below
  // the app version is the app version (the trailing ".0" is stripped, so 2.1.0 would read "2.1"; 2.2.2 keeps all three).
  assert.equal(versions[0], '2.2.2', 'the 2.2.2 block leads')
  const released = versions.find((v) => vNum(v) <= vNum(pkg.version))
  assert.equal(released, pkg.version.replace(/\.0$/, ''), 'the newest released block is the app version')
})

test('v2.2.2 (news_121) is the newest block, dated 2027-01-02, no sheet (no pop-up), not big, one Say thanks item in en, fr and es', () => {
  const b = entry('news_121')
  assert.equal(b.v, '2.2.2')
  assert.equal(b.date, '2027-01-02')
  assert.equal(newer('2.2.2'), undefined) // nothing newer than the 2.2.2 block
  assert.equal(older('2.2.2'), '2.2.1') // the resume-checkout block sits just below the together block
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sheet, 'no sheet: 2.2.2 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_121'))
    assert.equal(list.length, 1, `news_121 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_121 ${l}`)
  }
})

test('v2.2.1 (news_120) sits just below 2.2.2, dated 2027-01-02, no sheet (no pop-up), not big, one resume-checkout item in en, fr and es', () => {
  const b = entry('news_120')
  assert.equal(b.v, '2.2.1')
  assert.equal(b.date, '2027-01-02')
  assert.equal(newer('2.2.1'), '2.2.2') // the together block now leads
  assert.equal(older('2.2.1'), '2.2') // the Together (chip in) block sits just below the resume-checkout block
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sheet, 'no sheet: 2.2.1 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_120'))
    assert.equal(list.length, 1, `news_120 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_120 ${l}`)
  }
})

test('v2.2 (news_119) sits just below 2.2.1, dated 2026-12-29, has a one-time sheet, not big, one Chip in list item in en, fr and es', () => {
  const b = entry('news_119')
  assert.equal(b.v, '2.2')
  assert.equal(b.date, '2026-12-29')
  assert.equal(newer('2.2'), '2.2.1') // the resume-checkout block now leads
  assert.equal(older('2.2'), '2.1.16') // the first-deposit block sits just below the Together block
  assert.ok(!b.big, 'not big: no More dot (the one-time sheet shows it)')
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 1, 'one-time sheet with one row')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_119'))
    assert.equal(list.length, 1, `news_119 ${l}`)
    assert.ok(/NIM/.test(list[0]), `news_119 ${l} names NIM`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_119 ${l}`)
  }
})

test('v2.1.16 (news_118) sits just below 2.2, dated 2026-12-28, no sheet (no pop-up), not big, one first-deposit list item in en, fr and es', () => {
  const b = entry('news_118')
  assert.equal(b.v, '2.1.16')
  assert.equal(b.date, '2026-12-28')
  assert.equal(newer('2.1.16'), '2.2') // the Together block now leads
  assert.equal(older('2.1.16'), '2.1.15') // the lighter-Home block sits just below the first-deposit block
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.16 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_118'))
    assert.equal(list.length, 1, `news_118 ${l}`)
    assert.ok(/NIM/.test(list[0]), `news_118 ${l} names the first NIM`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_118 ${l}`)
  }
})

test('v2.1.15 (news_117) sits just below 2.1.16, dated 2026-12-27, no sheet (no pop-up), not big, one list item naming the strip in en, fr and es', () => {
  const b = entry('news_117')
  assert.equal(b.v, '2.1.15')
  assert.equal(b.date, '2026-12-27')
  assert.equal(newer('2.1.15'), '2.1.16') // the first-deposit block now leads
  assert.equal(older('2.1.15'), '2.1.14') // the no-longer-disappear block sits just below the lighter-Home block
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.15 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_117'))
    assert.equal(list.length, 1, `news_117 ${l}`)
    assert.ok(/strip|bande|franja/.test(list[0]), `news_117 ${l} names the strip`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_117 ${l}`)
  }
})

test('v2.1.14 (news_116) sits just below 2.1.15, dated 2026-12-27, no sheet (no pop-up), not big, one sold-out list item in en, fr and es', () => {
  const b = entry('news_116')
  assert.equal(b.v, '2.1.14')
  assert.equal(b.date, '2026-12-27')
  assert.equal(newer('2.1.14'), '2.1.15') // the lighter-Home block now leads
  assert.equal(older('2.1.14'), '2.1.13') // the Notify-me block sits just below the no-longer-disappear block
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.14 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_116'))
    assert.equal(list.length, 1, `news_116 ${l}`)
    assert.ok(/Sold out for now|Épuisé pour l’instant|Agotado por ahora/.test(list[0]), `news_116 ${l} names the sold-out label`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_116 ${l}`)
  }
})

test('v2.1.13 (news_115) sits just below 2.1.14, dated 2026-12-27, no sheet (no pop-up), not big, one sold-out list item in en, fr and es', () => {
  const b = entry('news_115')
  assert.equal(b.v, '2.1.13')
  assert.equal(b.date, '2026-12-27')
  assert.equal(newer('2.1.13'), '2.1.14') // the no-longer-disappear block now leads
  assert.equal(older('2.1.13'), '2.1.12') // the holiday-touch block sits just below the sold-out block
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.13 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_115'))
    assert.equal(list.length, 1, `news_115 ${l}`)
    assert.ok(/Sold out for now|Épuisé pour l’instant|Agotado por ahora/.test(list[0]), `news_115 ${l} names the sold-out label`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_115 ${l}`)
  }
})

test('v2.1.12 (news_114) sits just below 2.1.13, dated 2026-12-25, no sheet (no pop-up), not big, one holiday list item in en, fr and es', () => {
  const b = entry('news_114')
  assert.equal(b.v, '2.1.12')
  assert.equal(b.date, '2026-12-25')
  assert.equal(newer('2.1.12'), '2.1.13') // the sold-out block now leads
  assert.equal(older('2.1.12'), '2.1.11') // the new-pool block sits just below the holiday-touch block
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.12 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_114'))
    assert.equal(list.length, 1, `news_114 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_114 ${l}`)
  }
})

test('v2.1.11 (news_113) sits just below 2.1.12, dated 2026-12-24, no sheet (no pop-up), not big, one list item naming NimiqCafe in en, fr and es', () => {
  const b = entry('news_113')
  assert.equal(b.v, '2.1.11')
  assert.equal(b.date, '2026-12-24')
  assert.equal(newer('2.1.11'), '2.1.12') // the holiday-touch block now leads
  assert.equal(older('2.1.11'), '2.1.10') // the clearer-Change-button block sits just below the new-pool block
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.11 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_113'))
    assert.equal(list.length, 1, `news_113 ${l}`)
    assert.ok(list[0].includes('NimiqCafe') && list[0].includes('Nimiq Marketing Pool'), `news_113 ${l} names both new pools`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_113 ${l}`)
  }
})

test('v2.1.10 (news_112) sits just below 2.1.11, dated 2026-12-23, no sheet (no pop-up), not big, one list item in en, fr and es', () => {
  const b = entry('news_112')
  assert.equal(b.v, '2.1.10')
  assert.equal(b.date, '2026-12-23')
  assert.equal(newer('2.1.10'), '2.1.11') // the new-pool block now leads
  assert.equal(older('2.1.10'), '2.1.9') // the avatars-and-night release sits just below the clearer-Change-button block
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.10 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_112'))
    assert.equal(list.length, 1, `news_112 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_112 ${l}`)
  }
})

test('v2.1.9 (news_111) sits just below 2.1.10, dated 2026-12-23, no sheet (no pop-up), not big, one list item in en, fr and es', () => {
  const b = entry('news_111')
  assert.equal(b.v, '2.1.9')
  assert.equal(b.date, '2026-12-23')
  assert.equal(newer('2.1.9'), '2.1.10') // the clearer-Change-button block now leads
  assert.equal(older('2.1.9'), '2.1.8') // the avatars-and-night release sits just above the change-pool block
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.9 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_111'))
    assert.equal(list.length, 1, `news_111 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_111 ${l}`)
  }
})

test('v2.1.8 (news_110) sits just below 2.1.9, dated 2026-12-23, no sheet (no pop-up), not big, one list item in en, fr and es', () => {
  const b = entry('news_110')
  assert.equal(b.v, '2.1.8')
  assert.equal(b.date, '2026-12-23')
  assert.equal(newer('2.1.8'), '2.1.9') // the avatars-and-night block now leads
  assert.equal(older('2.1.8'), '2.1.7') // the change-pool release sits just above 2.1.7
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.8 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_110'))
    assert.equal(list.length, 1, `news_110 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_110 ${l}`)
  }
})

test('v2.1.7 (news_109) sits just below 2.1.8, dated 2026-12-22, no sheet (no pop-up), not big, one list item in en, fr and es', () => {
  const b = entry('news_109')
  assert.equal(b.v, '2.1.7')
  assert.equal(b.date, '2026-12-22')
  assert.equal(newer('2.1.7'), '2.1.8') // the change-pool block sits just above it
  assert.equal(older('2.1.7'), '2.1.6') // the no-share-XP release sits just above 2.1.6
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.7 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_109'))
    assert.equal(list.length, 1, `news_109 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_109 ${l}`)
  }
})

test('v2.1.6 (news_108) sits just below 2.1.7, dated 2026-12-22, no sheet (no pop-up), not big, one list item in en, fr and es', () => {
  const b = entry('news_108')
  assert.equal(b.v, '2.1.6')
  assert.equal(b.date, '2026-12-22')
  assert.equal(newer('2.1.6'), '2.1.7') // the 2.1.7 block now leads
  assert.equal(older('2.1.6'), '2.1.5') // the Global board release sits just above 2.1.5
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.6 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_108'))
    assert.equal(list.length, 1, `news_108 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_108 ${l}`)
  }
})

test('v2.1.5 (news_107) sits just below 2.1.6, dated 2026-12-22, no sheet (no pop-up), not big, one list item in en, fr and es', () => {
  const b = entry('news_107')
  assert.equal(b.v, '2.1.5')
  assert.equal(b.date, '2026-12-22')
  assert.equal(newer('2.1.5'), '2.1.6') // the 2.1.6 block now leads
  assert.equal(older('2.1.5'), '2.1.4')
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.5 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_107'))
    assert.equal(list.length, 1, `news_107 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_107 ${l}`)
  }
})

test('v2.1.4 (news_106) sits just below 2.1.5, dated 2026-12-22, no sheet (no pop-up), not big, one list item in en, fr and es', () => {
  const b = entry('news_106')
  assert.equal(b.v, '2.1.4')
  assert.equal(b.date, '2026-12-22')
  assert.equal(newer('2.1.4'), '2.1.5') // the 2.1.5 block now leads
  assert.equal(older('2.1.4'), '2.1.3')
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.4 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_106'))
    assert.equal(list.length, 1, `news_106 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_106 ${l}`)
  }
})

test('v2.1.3 (news_105) sits just below 2.1.4, dated 2026-12-22, no sheet (no pop-up), not big, one list item in en, fr and es', () => {
  const b = entry('news_105')
  assert.equal(b.v, '2.1.3')
  assert.equal(b.date, '2026-12-22')
  assert.equal(newer('2.1.3'), '2.1.4') // the 2.1.4 block now leads
  assert.equal(older('2.1.3'), '2.1.2')
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.3 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_105'))
    assert.equal(list.length, 1, `news_105 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_105 ${l}`)
  }
})

test('v2.1.2 (news_104) sits just below 2.1.3, dated 2026-12-21, no sheet (no pop-up), not big, one list item in en, fr and es', () => {
  const b = entry('news_104')
  assert.equal(b.v, '2.1.2')
  assert.equal(b.date, '2026-12-21')
  assert.equal(newer('2.1.2'), '2.1.3') // the 2.1.3 block now leads
  assert.equal(older('2.1.2'), '2.1.1')
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.2 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_104'))
    assert.equal(list.length, 1, `news_104 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_104 ${l}`)
  }
})

test('v2.1.1 (news_103) sits just below 2.1.2, dated 2026-12-21, no sheet (no pop-up), not big, one list item in en, fr and es', () => {
  const b = entry('news_103')
  assert.equal(b.v, '2.1.1')
  assert.equal(b.date, '2026-12-21')
  assert.equal(newer('2.1.1'), '2.1.2') // the 2.1.2 block now leads
  assert.equal(older('2.1.1'), '2.1')
  assert.ok(!b.big, 'not big: a line in What’s new only, no More dot')
  assert.ok(!b.sum)
  assert.ok(!b.sheet, 'no sheet: 2.1.1 shows no one-time pop-up')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_103'))
    assert.equal(list.length, 1, `news_103 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_103 ${l}`)
  }
})

test('v2.1 (news_102) sits just below 2.1.1, dated 2026-12-20, a one-row sheet (Get it now to the catalog), not big, one list item in en, fr and es', () => {
  const b = entry('news_102')
  assert.equal(b.v, '2.1')
  assert.equal(b.date, '2026-12-20')
  assert.equal(newer('2.1'), '2.1.1') // the 2.1.1 block now leads
  assert.equal(older('2.1'), '2.0.2')
  assert.ok(!b.big, 'not big: the one-time sheet shows it, no More dot of its own')
  assert.ok(!b.sum)
  assert.equal(b.sheet.length, 1)
  assert.deepEqual(b.sheet.map((r) => r.icon), ['sparkle']) // no bolt icon in the set
  assert.deepEqual(b.sheet.map((r) => r.go || null), ['catalog'])
  for (const key of b.sheet.flatMap((r) => [r.title, r.line])) {
    for (const l of ['en', 'fr', 'es']) {
      const s = T[l](key)
      assert.ok(s && s !== key, `${key} ${l} exists`)
      assert.ok(!s.replace(/Dibs!/g, '').includes('!') && !s.includes('—'), `${key} ${l} no em dash / "!"`)
    }
  }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_102'))
    assert.equal(list.length, 1, `news_102 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_102 ${l}`)
  }
})

test('v2.0.2 (news_101) sits just below 2.1, dated 2026-12-18, a one-row sheet (the Collection to the collection page), not big, one list item in en, fr and es', () => {
  const b = entry('news_101')
  assert.equal(b.v, '2.0.2')
  assert.equal(b.date, '2026-12-18')
  assert.equal(newer('2.0.2'), '2.1') // the 2.1 block now leads
  assert.equal(older('2.0.2'), '2.0.1')
  assert.ok(!b.big, 'not big: the one-time sheet shows it, no More dot of its own')
  assert.ok(!b.sum)
  assert.equal(b.sheet.length, 1)
  assert.deepEqual(b.sheet.map((r) => r.icon), ['gift'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), ['collection'])
  for (const key of b.sheet.flatMap((r) => [r.title, r.line])) {
    for (const l of ['en', 'fr', 'es']) {
      const s = T[l](key)
      assert.ok(s && s !== key, `${key} ${l} exists`)
      assert.ok(!s.replace(/Dibs!/g, '').includes('!') && !s.includes('—'), `${key} ${l} no em dash / "!"`)
    }
  }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_101'))
    assert.equal(list.length, 1, `news_101 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_101 ${l}`)
  }
})

test('v2.0.1 (news_100) sits just below 2.0.2, dated 2026-12-18, a two-row sheet (avatars, small-screen fit), not big, one list item in en, fr and es', () => {
  const b = entry('news_100')
  assert.equal(b.v, '2.0.1')
  assert.equal(b.date, '2026-12-18')
  assert.equal(newer('2.0.1'), '2.0.2') // the 2.0.2 block now leads
  assert.equal(older('2.0.1'), '2.0')
  assert.ok(!b.big, 'not big: the one-time sheet shows it, no More dot of its own')
  assert.ok(!b.sum)
  assert.equal(b.sheet.length, 2)
  assert.deepEqual(b.sheet.map((r) => r.icon), ['users', 'sparkle'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), ['profile', null])
  for (const key of b.sheet.flatMap((r) => [r.title, r.line])) {
    for (const l of ['en', 'fr', 'es']) {
      const s = T[l](key)
      assert.ok(s && s !== key, `${key} ${l} exists`)
      assert.ok(!s.replace(/Dibs!/g, '').includes('!') && !s.includes('—'), `${key} ${l} no em dash / "!"`)
    }
  }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_100'))
    assert.equal(list.length, 1, `news_100 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_100 ${l}`)
  }
})

test('v2.0 (news_99) sits just below 2.0.1, dated 2026-12-15, a hero sheet with its own title and Dib line, three rows, one item naming the look, Dib and the monthly challenge', () => {
  const b = entry('news_99')
  assert.equal(b.v, '2.0')
  assert.equal(b.date, '2026-12-15')
  assert.equal(newer('2.0'), '2.0.1') // the 2.0.1 block now leads
  assert.equal(older('2.0'), '1.11.8')
  assert.ok(!b.big, 'not big: the one-time sheet shows it, no More dot of its own')
  assert.ok(!b.sum)
  // Hero: a waving Dib with the release's own title and Dib line, then three rows.
  assert.equal(b.hero, true)
  assert.equal(b.title, 'bigup_20_title')
  assert.equal(b.dib, 'bigup_20_dib')
  assert.equal(b.sheet.length, 3)
  assert.deepEqual(b.sheet.map((r) => r.icon), ['sparkle', 'heart', 'flag'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), [null, 'home', 'profile'])
  for (const key of [b.title, b.dib, ...b.sheet.flatMap((r) => [r.title, r.line])]) {
    for (const l of ['en', 'fr', 'es']) {
      const s = T[l](key)
      assert.ok(s && s !== key, `${key} ${l} exists`)
      assert.ok(!s.replace(/Dibs!/g, '').includes('!') && !s.includes('—'), `${key} ${l} no em dash / "!"`)
    }
  }
  // The monthly-challenge row says the real target (lib/monthly.js MONTHLY_TARGET = 20).
  for (const l of ['en', 'fr', 'es']) assert.ok(T[l]('bigup_20_3b').includes('20'), `bigup_20_3b ${l} names 20 quests`)
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_99'))
    assert.equal(list.length, 1, `news_99 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_99 ${l}`)
  }
})

test('v1.11.8 (news_98) sits just below 2.0, dated 2026-12-11, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_98')
  assert.equal(b.v, '1.11.8')
  assert.equal(b.date, '2026-12-11')
  assert.equal(newer('1.11.8'), '2.0') // the 2.0 block leads now, ahead of the version bump
  assert.equal(older('1.11.8'), '1.11.7')
  assert.ok(!b.big, 'not big: the order-slow notice and welcome-back banner light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.11.8')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_98'))
    assert.equal(list.length, 1, `news_98 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_98 ${l}`)
  }
})

test('v1.11.7 (news_97) sits just below 1.11.8, dated 2026-12-11, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_97')
  assert.equal(b.v, '1.11.7')
  assert.equal(b.date, '2026-12-11')
  assert.equal(newer('1.11.7'), '1.11.8') // 1.11.8 sits above it now
  assert.equal(older('1.11.7'), '1.11.6')
  assert.ok(!b.big, 'not big: the accounts rows and chips readability fix lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.11.7')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_97'))
    assert.equal(list.length, 1, `news_97 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_97 ${l}`)
  }
})

test('v1.11.6 (news_96) sits just below 1.11.7, dated 2026-12-11, not big, no sum, no sheet, one item naming Change card in en, fr and es', () => {
  const b = entry('news_96')
  assert.equal(b.v, '1.11.6')
  assert.equal(b.date, '2026-12-11')
  assert.equal(newer('1.11.6'), '1.11.7') // 1.11.7 sits above it now
  assert.equal(older('1.11.6'), '1.11.5')
  assert.ok(!b.big, 'not big: the Change card opening-version change lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.11.6')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_96'))
    assert.equal(list.length, 1, `news_96 ${l}`)
    assert.ok(list[0].includes(T[l]('avail_change')), `news_96 ${l} uses the Change card label`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_96 ${l}`)
  }
})

test('v1.11.5 (news_95) sits just below 1.11.6, dated 2026-12-11, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_95')
  assert.equal(b.v, '1.11.5')
  assert.equal(b.date, '2026-12-11')
  assert.equal(newer('1.11.5'), '1.11.6') // 1.11.6 sits above it now
  assert.equal(older('1.11.5'), '1.11.4')
  assert.ok(!b.big, 'not big: the Preferences sub-line wording lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.11.5')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_95'))
    assert.equal(list.length, 1, `news_95 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_95 ${l}`)
  }
})

test('v1.11.4 (news_94) sits just below 1.11.5, dated 2026-12-11, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_94')
  assert.equal(b.v, '1.11.4')
  assert.equal(b.date, '2026-12-11')
  assert.equal(newer('1.11.4'), '1.11.5') // 1.11.5 sits above it now
  assert.equal(older('1.11.4'), '1.11.3')
  assert.ok(!b.big, 'not big: the Amazon description wording lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.11.4')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_94'))
    assert.equal(list.length, 1, `news_94 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_94 ${l}`)
  }
})

test('v1.11.3 (news_93) sits just below 1.11.4, dated 2026-12-11, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_93')
  assert.equal(b.v, '1.11.3')
  assert.equal(b.date, '2026-12-11')
  assert.equal(newer('1.11.3'), '1.11.4') // 1.11.4 sits above it now
  assert.equal(older('1.11.3'), '1.11.2')
  assert.ok(!b.big, 'not big: the Android birthday-date fix lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.11.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_93'))
    assert.equal(list.length, 1, `news_93 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_93 ${l}`)
  }
})

test('v1.11.2 (news_92) sits just below 1.11.3, dated 2026-12-11, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_92')
  assert.equal(b.v, '1.11.2')
  assert.equal(b.date, '2026-12-11')
  assert.equal(newer('1.11.2'), '1.11.3') // 1.11.3 sits above it now
  assert.equal(older('1.11.2'), '1.11.1')
  assert.ok(!b.big, 'not big: the birthday date-picker fix lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.11.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_92'))
    assert.equal(list.length, 1, `news_92 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_92 ${l}`)
  }
})

test('v1.11.1 (news_91) sits just below 1.11.2, dated 2026-12-10, not big, a two-row sheet: a calendar row with no link, then a gift row opening the catalog, two items on start-by and occasions', () => {
  const b = entry('news_91')
  assert.equal(b.v, '1.11.1')
  assert.equal(b.date, '2026-12-10')
  assert.equal(newer('1.11.1'), '1.11.2') // 1.11.2 sits above it now
  assert.equal(older('1.11.1'), '1.11')
  assert.ok(!b.big, 'not big: the one-time sheet shows it, no More dot of its own')
  assert.ok(!b.sum)
  // The big-update sheet: two rows, the first (calendar) has no link, the second (gift) opens the catalog.
  assert.equal(b.sheet.length, 2, 'two rows')
  assert.equal(b.sheet[0].icon, 'calendar')
  assert.ok(!b.sheet[0].go && !b.sheet[0].sheet, 'the first row has no link')
  assert.equal(b.sheet[1].icon, 'gift')
  assert.equal(b.sheet[1].go, 'catalog')
  for (const row of b.sheet) for (const l of ['en', 'fr', 'es']) for (const key of [row.title, row.line]) {
    const s = T[l](key)
    assert.ok(s && s !== key, `${key} ${l} exists`)
    assert.ok(!s.replace(/Dibs!/g, '').includes('!') && !s.includes('—'), `${key} ${l} no em dash / "!"`)
  }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_91'))
    assert.equal(list.length, 2, `news_91 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_91 ${l}`)
  }
})

test('v1.11 (news_90) sits just below 1.11.1, dated 2026-12-08, not big, a two-row sheet opening the catalog, one item naming the new brands and the weekly plan', () => {
  const b = entry('news_90')
  assert.equal(b.v, '1.11')
  assert.equal(b.date, '2026-12-08')
  assert.equal(newer('1.11'), '1.11.1') // 1.11.1 sits above it now
  assert.equal(older('1.11'), '1.10.3')
  assert.ok(!b.big, 'not big: the one-time sheet shows it, no More dot of its own')
  assert.ok(!b.sum)
  // The big-update sheet: two rows, the first opens the catalog, the second (the weekly plan) has no link.
  assert.equal(b.sheet.length, 2, 'two rows')
  assert.equal(b.sheet[0].go, 'catalog')
  assert.equal(b.sheet[0].icon, 'bag')
  assert.equal(b.sheet[1].icon, 'calendar')
  assert.ok(!b.sheet[1].go && !b.sheet[1].sheet, 'the second row has no link')
  for (const row of b.sheet) for (const l of ['en', 'fr', 'es']) for (const key of [row.title, row.line]) {
    const s = T[l](key)
    assert.ok(s && s !== key, `${key} ${l} exists`)
    assert.ok(!s.replace(/Dibs!/g, '').includes('!') && !s.includes('—'), `${key} ${l} no em dash / "!"`)
  }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_90'))
    assert.equal(list.length, 1, `news_90 ${l}`)
    for (const brand of ['Battle.net', 'Meta Quest', 'Etsy', 'LEGO', 'Eurostar']) assert.ok(list[0].includes(brand), `news_90 ${l} names ${brand}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_90 ${l}`)
  }
  // "to catch up", not "behind".
  const catchUp = { en: 'catch up', fr: 'rattraper', es: 'recuperar' }
  for (const l of ['en', 'fr', 'es']) assert.ok(T[l]('news_90').includes(catchUp[l]), `news_90 ${l} says to catch up`)
})

test('v1.10.3 (news_89) sits just below 1.11, dated 2026-12-06, not big, no sum, no sheet, one item naming Preferences in en, fr and es', () => {
  const b = entry('news_89')
  assert.equal(b.v, '1.10.3')
  assert.equal(b.date, '2026-12-06')
  assert.equal(newer('1.10.3'), '1.11')
  assert.equal(older('1.10.3'), '1.10.2')
  assert.ok(!b.big, 'not big: no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.10.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_89'))
    assert.equal(list.length, 1, `news_89 ${l}`)
    assert.match(T[l]('news_89'), /Preferences|Préférences|Preferencias/, `news_89 ${l} points to the switch`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_89 ${l}`)
  }
})

test('v1.10.2 (news_88) sits just below 1.10.3, dated 2026-12-05, not big, no sum, no sheet, one item naming Canopy in en, fr and es', () => {
  const b = entry('news_88')
  assert.equal(b.v, '1.10.2')
  assert.equal(b.date, '2026-12-05')
  assert.equal(newer('1.10.2'), '1.10.3')
  assert.equal(older('1.10.2'), '1.10.1')
  assert.ok(!b.big, 'not big: no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.10.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_88'))
    assert.equal(list.length, 1, `news_88 ${l}`)
    assert.match(T[l]('news_88'), /Canop|Dosel/, `news_88 ${l} names the new badge`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_88 ${l}`)
  }
})

test('v1.0.5 (news_10) sits between 1.0.6 and 1.0.4, with the same items in en, fr and es', () => {
  assert.equal(entry('news_10').v, '1.0.5')
  assert.equal(newer('1.0.5'), '1.0.6')
  assert.equal(older('1.0.5'), '1.0.4')
  for (const l of ['en', 'fr', 'es']) assert.equal(items(T[l]('news_10')).length, 2, `news_10 ${l}`)
})

test('a two-digit patch is newer: 1.0.10 after 1.0.9', () => {
  assert.ok(vNum('1.0.10') > vNum('1.0.9'))
  assert.equal(older('1.0.10'), '1.0.9')
})

test('1.1.3 (news_16) comes right after 1.1.4, then 1.1.2 (news_15), 1.1.1 (news_14), 1.1.0 (shown as 1.1, like 1.0.0 as 1.0), 1.0.10', () => {
  assert.ok(vNum('1.1.3') > vNum('1.1.2') && vNum('1.1.2') > vNum('1.1.1') && vNum('1.1.1') > vNum('1.1') && vNum('1.1') > vNum('1.0.10'))
  assert.equal(entry('news_16').v, '1.1.3')
  assert.equal(entry('news_15').v, '1.1.2')
  assert.equal(entry('news_14').v, '1.1.1')
  assert.equal(entry('news_13').v, '1.1')
  assert.equal(older('1.1.3'), '1.1.2')
  assert.equal(older('1.1.2'), '1.1.1')
  assert.equal(older('1.1.1'), '1.1')
  assert.equal(older('1.1'), '1.0.10')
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
  assert.equal(entry('news_17').v, '1.1.4')
  assert.equal(older('1.1.4'), '1.1.3')
  assert.ok(!entry('news_17').big)
  for (const l of ['en', 'fr', 'es']) assert.equal(items(T[l]('news_17')).length, 2, `news_17 ${l}`)
})

test('v1.1.5 (news_18) comes right after 1.1.6, then 1.1.4, dated 2026-11-13, not big, two items naming Profile in each language', () => {
  const b = entry('news_18')
  assert.ok(vNum('1.1.5') > vNum('1.1.4'))
  assert.equal(b.v, '1.1.5')
  assert.equal(b.date, '2026-11-13')
  assert.ok(!b.big)
  assert.equal(older('1.1.5'), '1.1.4')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_18'))
    assert.equal(list.length, 2, `news_18 ${l}`)
    assert.ok(list[0].includes(T[l]('tab_profile')), `news_18 ${l} uses the tab name`)
  }
})

test('v1.1.6 (news_19) comes right after 1.1.7, then 1.1.5, dated 2026-11-13, not big, two items naming Profile and light mode', () => {
  const b = entry('news_19')
  assert.ok(vNum('1.1.6') > vNum('1.1.5'))
  assert.equal(b.v, '1.1.6')
  assert.equal(b.date, '2026-11-13')
  assert.ok(!b.big)
  assert.equal(older('1.1.6'), '1.1.5')
  const light = { en: 'light mode', fr: 'mode clair', es: 'modo claro' }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_19'))
    assert.equal(list.length, 2, `news_19 ${l}`)
    assert.ok(list[0].includes(T[l]('tab_profile')), `news_19 ${l} uses the tab name`)
    assert.ok(list[1].toLowerCase().includes(light[l]) && light[l].includes(T[l]('theme_light').toLowerCase()), `news_19 ${l} names light mode`)
  }
})

test('v1.1.7 (news_20) comes right after 1.1.8, then 1.1.6, dated 2026-11-13, not big, one item naming the five brands, not Flightgift', () => {
  const b = entry('news_20')
  assert.ok(vNum('1.1.7') > vNum('1.1.6'))
  assert.equal(b.v, '1.1.7')
  assert.equal(b.date, '2026-11-13')
  assert.ok(!b.big)
  assert.equal(older('1.1.7'), '1.1.6')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_20'))
    assert.equal(list.length, 1, `news_20 ${l}`)
    for (const b of ['Steam', 'Best Buy', 'Apple', 'Uber', 'Fortnite']) assert.ok(list[0].includes(b), `news_20 ${l} names ${b}`)
    assert.ok(!list[0].includes('Flightgift'), `news_20 ${l} does not name Flightgift`)
  }
})

test('v1.1.8 (news_21) comes right after 1.1.9, then 1.1.7, dated 2026-11-13, not big, two items in en, fr and es', () => {
  const b = entry('news_21')
  assert.ok(vNum('1.1.8') > vNum('1.1.7'))
  assert.equal(b.v, '1.1.8')
  assert.equal(b.date, '2026-11-13')
  assert.ok(!b.big, 'not big: no news dot')
  assert.equal(older('1.1.8'), '1.1.7')
  for (const l of ['en', 'fr', 'es']) assert.equal(items(T[l]('news_21')).length, 2, `news_21 ${l}`)
})

test('v1.1.9 (news_22) comes right after 1.1.10, then 1.1.8, dated 2026-11-13, big with a summary, one item in en, fr and es', () => {
  const b = entry('news_22')
  assert.ok(vNum('1.1.9') > vNum('1.1.8'))
  assert.equal(b.v, '1.1.9')
  assert.equal(b.date, '2026-11-13')
  assert.equal(b.big, true, 'big: the news dot lights up')
  assert.equal(b.sum, 'news_sum_22')
  assert.equal(older('1.1.9'), '1.1.8')
  const want = { en: 'An important fix for unlocking', fr: 'Un correctif important pour le déblocage', es: 'Una corrección importante para el desbloqueo' }
  const start = { en: 'Fixed: ', fr: 'Corrigé : ', es: 'Corregido: ' }
  for (const l of ['en', 'fr', 'es']) {
    assert.equal(T[l](b.sum, { n: b.n }), want[l], l)
    const list = items(T[l]('news_22'))
    assert.equal(list.length, 1, `news_22 ${l}`)
    assert.ok(list[0].startsWith(start[l]), `news_22 ${l}`)
    assert.ok(!list[0].includes('!') && !list[0].includes('—'), `news_22 ${l}`)
  }
})

test('a two-digit patch is newer: 1.1.10 after 1.1.9 (numeric order, as 1.0.10 after 1.0.9)', () => {
  assert.ok(vNum('1.1.10') > vNum('1.1.9'))
  assert.ok(vNum('1.1.10') < vNum('1.2'))
  assert.equal(older('1.1.10'), '1.1.9')
})

test('v1.1.10 (news_23) comes right after 1.1.11, then 1.1.9, dated 2026-11-13, not big, two items naming the Add NIM page in en, fr and es', () => {
  const b = entry('news_23')
  assert.equal(b.v, '1.1.10')
  assert.equal(b.date, '2026-11-13')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.1.10'), '1.1.9')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_23'))
    assert.equal(list.length, 2, `news_23 ${l}`)
    assert.ok(list[1].includes(T[l]('goal_add_nim')), `news_23 ${l} uses the page's name`)
    for (const it of list) assert.ok(!it.includes('!') && !it.includes('—'), `news_23 ${l}`)
  }
})

test('v1.1.11 (news_24) comes right after 1.1.12, then 1.1.10, dated 2026-11-13, not big, one item naming Dibs in numbers in en, fr and es', () => {
  const b = entry('news_24')
  assert.ok(vNum('1.1.11') > vNum('1.1.10'))
  assert.equal(b.v, '1.1.11')
  assert.equal(b.date, '2026-11-13')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.1.11'), '1.1.10')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_24'))
    assert.equal(list.length, 1, `news_24 ${l}`)
    assert.ok(list[0].includes(T[l]('numbers_title')), `news_24 ${l} uses the page's name`)
    assert.ok(!list[0].includes('!') && !list[0].includes('—'), `news_24 ${l}`)
  }
})

test('v1.1.12 (news_25) comes right after 1.1.13, then 1.1.11, dated 2026-11-13, not big, three items naming the steps, Profile, More and Rewards in en, fr and es', () => {
  const b = entry('news_25')
  assert.ok(vNum('1.1.12') > vNum('1.1.11'))
  assert.equal(b.v, '1.1.12')
  assert.equal(b.date, '2026-11-13')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.1.12'), '1.1.11')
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
  const b = entry('news_26')
  assert.ok(vNum('1.1.13') > vNum('1.1.12'))
  assert.equal(b.v, '1.1.13')
  assert.equal(b.date, '2026-11-13')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.1.13'), '1.1.12')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_26'))
    assert.equal(list.length, 2, `news_26 ${l}`)
    assert.ok(list[1].includes(T[l]('tab_more')), `news_26 ${l} names the More tab`)
    for (const it of list) assert.ok(!it.includes('!') && !it.includes('—'), `news_26 ${l}`)
  }
})

test('v1.2 (news_27) comes right after 1.2.1, then 1.1.13, big with a summary, three items in en, fr and es', () => {
  const b = entry('news_27')
  assert.ok(vNum('1.2') > vNum('1.1.13'))
  assert.equal(b.v, '1.2')
  assert.equal(b.date, '2026-11-14')
  assert.equal(b.big, true, 'big: the news dot lights up')
  assert.equal(b.sum, 'news_sum_27')
  assert.equal(older('1.2'), '1.1.13')
  const want = { en: 'Daily quests are here', fr: 'Les quêtes du jour sont là', es: 'Llegan las misiones diarias' }
  for (const l of ['en', 'fr', 'es']) {
    assert.equal(T[l](b.sum, { n: b.n }), want[l], l)
    const list = items(T[l]('news_27'))
    assert.equal(list.length, 3, `news_27 ${l}`)
    assert.ok(list[0].includes(T[l]('quests_title')), `news_27 ${l} names Quests`)
    for (const it of list) assert.ok(!it.includes('!') && !it.includes('—'), `news_27 ${l}`)
  }
})

test('v1.2.1 (news_28) comes right after 1.2.2, then 1.2, dated 2026-11-14, not big, two items in en, fr and es', () => {
  const b = entry('news_28')
  assert.ok(vNum('1.2.1') > vNum('1.2'))
  assert.equal(b.v, '1.2.1')
  assert.equal(b.date, '2026-11-14')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.2.1'), '1.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_28'))
    assert.equal(list.length, 2, `news_28 ${l}`)
    // "Dibs!" is the one allowed exclamation; no other "!" and no em dash.
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_28 ${l}`)
  }
})

test('v1.2.2 (news_29) comes right after 1.2.3, then 1.2.1, dated 2026-11-14, not big, two items in en, fr and es', () => {
  const b = entry('news_29')
  assert.ok(vNum('1.2.2') > vNum('1.2.1'))
  assert.equal(b.v, '1.2.2')
  assert.equal(b.date, '2026-11-14')
  assert.ok(!b.big, 'not big: someone who saw 1.2 gets no dot')
  assert.ok(!b.sum)
  assert.equal(older('1.2.2'), '1.2.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_29'))
    assert.equal(list.length, 2, `news_29 ${l}`)
    // "Dibs!" is the one allowed exclamation; no other "!" and no em dash.
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_29 ${l}`)
  }
})

test('v1.2.3 (news_30) comes right after 1.2.4, then 1.2.2, dated 2026-11-14, not big, two items in en, fr and es', () => {
  const b = entry('news_30')
  assert.ok(vNum('1.2.3') > vNum('1.2.2'))
  assert.equal(b.v, '1.2.3')
  assert.equal(b.date, '2026-11-14')
  assert.ok(!b.big, 'not big: someone who saw 1.2 gets no dot')
  assert.ok(!b.sum)
  assert.equal(older('1.2.3'), '1.2.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_30'))
    assert.equal(list.length, 2, `news_30 ${l}`)
    // "Dibs!" is the one allowed exclamation; no other "!" and no em dash.
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_30 ${l}`)
  }
})

test('v1.2.4 (news_31) comes right after 1.2.5, then 1.2.3, dated 2026-11-14, not big, three items in en, fr and es', () => {
  const b = entry('news_31')
  assert.ok(vNum('1.2.4') > vNum('1.2.3'))
  assert.equal(b.v, '1.2.4')
  assert.equal(b.date, '2026-11-14')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.2.4'), '1.2.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_31'))
    assert.equal(list.length, 3, 'news_31 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_31 ' + l)
  }
})

test('v1.2.5 (news_32) comes right after 1.2.6, then 1.2.4, dated 2026-11-15, not big, two items in en, fr and es', () => {
  const b = entry('news_32')
  assert.ok(vNum('1.2.5') > vNum('1.2.4'))
  assert.equal(b.v, '1.2.5')
  assert.equal(b.date, '2026-11-15')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.2.5'), '1.2.4')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_32'))
    assert.equal(list.length, 2, 'news_32 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_32 ' + l)
  }
})

test('v1.2.6 (news_33) comes right after 1.2.7, then 1.2.5, dated 2026-11-15, not big, two items in en, fr and es', () => {
  const b = entry('news_33')
  assert.ok(vNum('1.2.6') > vNum('1.2.5'))
  assert.equal(b.v, '1.2.6')
  assert.equal(b.date, '2026-11-15')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.2.6'), '1.2.5')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_33'))
    assert.equal(list.length, 2, 'news_33 ' + l)
    // "Did you know?" is a question, not an exclamation: no "!" and no em dash.
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_33 ' + l)
  }
})

test('v1.2.7 (news_34) comes right after 1.2.8, then 1.2.6, dated 2026-11-15, not big, one item in en, fr and es', () => {
  const b = entry('news_34')
  assert.ok(vNum('1.2.7') > vNum('1.2.6'))
  assert.equal(b.v, '1.2.7')
  assert.equal(b.date, '2026-11-15')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.2.7'), '1.2.6')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_34'))
    assert.equal(list.length, 1, 'news_34 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_34 ' + l)
  }
})

test('v1.2.8 (news_35) comes right after 1.2.9, then 1.2.7, dated 2026-11-15, not big, one item in en, fr and es', () => {
  const b = entry('news_35')
  assert.ok(vNum('1.2.8') > vNum('1.2.7'))
  assert.equal(b.v, '1.2.8')
  assert.equal(b.date, '2026-11-15')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.2.8'), '1.2.7')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_35'))
    assert.equal(list.length, 1, 'news_35 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_35 ' + l)
  }
})

test('v1.2.9 (news_36) comes right after 1.2.10, then 1.2.8, dated 2026-11-15, not big, two items in en, fr and es', () => {
  const b = entry('news_36')
  assert.ok(vNum('1.2.9') > vNum('1.2.8'))
  assert.equal(b.v, '1.2.9')
  assert.equal(b.date, '2026-11-15')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.2.9'), '1.2.8')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_36'))
    assert.equal(list.length, 2, 'news_36 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_36 ' + l)
  }
})

test('v1.2.10 (news_37) comes right after 1.2.11, then 1.2.9, dated 2026-11-15, not big, one item in en, fr and es', () => {
  const b = entry('news_37')
  assert.ok(vNum('1.2.10') > vNum('1.2.9'))
  assert.equal(b.v, '1.2.10')
  assert.equal(b.date, '2026-11-15')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.2.10'), '1.2.9')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_37'))
    assert.equal(list.length, 1, 'news_37 ' + l)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_37 ' + l)
  }
})

test('v1.2.11 (news_38) comes right after 1.3, then 1.2.10, dated 2026-11-15, not big, one item in en, fr and es', () => {
  const b = entry('news_38')
  assert.ok(vNum('1.2.11') > vNum('1.2.10'))
  assert.equal(b.v, '1.2.11')
  assert.equal(b.date, '2026-11-15')
  assert.ok(!b.big, 'not big: no news dot')
  assert.ok(!b.sum)
  assert.equal(older('1.2.11'), '1.2.10')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_38'))
    assert.equal(list.length, 1, `news_38 ${l}`)
    // Names Savings in each language, no "!" and no em dash.
    assert.ok(list[0].includes(T[l]('tab_stake')), `news_38 ${l} names Savings`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), 'news_38 ' + l)
  }
})

test('v1.10 (news_86) dated 2026-12-04, newer than 1.9.7, a three-row sheet, one item in en, fr and es', () => {
  const b = entry('news_86')
  assert.ok(vNum('1.10') > vNum('1.9.7'))
  assert.equal(NEWS[35].key, 'news_86') // the thirty-sixth entry now (2.2.2, 2.2.1 and 2.2 lead, then 2.1.16 … 1.10.1 above it)
  assert.equal(b.v, '1.10')
  assert.equal(b.date, '2026-12-04')
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 3, 'the 1.10 big-update sheet, three rows')
  assert.deepEqual(b.sheet.map((r) => r.icon), ['sparkle', 'tabHistory', 'chart'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), ['poolRewards', 'history', null])
  assert.equal(b.sheet[1].focus, 'rewards') // row 2 opens History on the Rewards filter
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_86'))
    assert.equal(list.length, 1, `news_86 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_86 ${l}`)
  }
})

test('v1.10.1 (news_87) dated 2026-12-05, newer than 1.10, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_87')
  assert.ok(vNum('1.10.1') > vNum('1.10'))
  assert.equal(NEWS[34].key, 'news_87') // the thirty-fifth entry now (2.2.2, 2.2.1 and 2.2 lead, then 2.1.16 … 1.10.2 above it)
  assert.equal(b.v, '1.10.1')
  assert.equal(b.date, '2026-12-05')
  assert.ok(!b.big, 'a display-only patch lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.10.1')
  assert.equal(newer('1.10'), '1.10.1')
  assert.equal(older('1.10.1'), '1.10')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_87'))
    assert.equal(list.length, 1, `news_87 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_87 ${l}`)
  }
})

test('v1.9.7 (news_85) is the newest block, dated 2026-12-03, newer than 1.9.6 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_85')
  assert.ok(vNum('1.9.7') > vNum('1.9.6')) // the seventh 1.9 patch sorts after the sixth
  assert.equal(b.v, '1.9.7')
  assert.equal(b.date, '2026-12-03')
  assert.ok(!b.big, 'not big: a more readable Friends privacy section lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.9.7')
  assert.equal(older('1.9.7'), '1.9.6')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_85'))
    assert.equal(list.length, 1, `news_85 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_85 ${l}`)
  }
})

test('v1.9.6 (news_84) is now index 1, dated 2026-12-03, newer than 1.9.5 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_84')
  assert.ok(vNum('1.9.6') > vNum('1.9.5')) // the sixth 1.9 patch sorts after the fifth
  assert.equal(b.v, '1.9.6')
  assert.equal(b.date, '2026-12-03')
  assert.ok(!b.big, 'not big: the FAQ and Privacy refresh lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.9.6')
  assert.equal(older('1.9.6'), '1.9.5')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_84'))
    assert.equal(list.length, 1, `news_84 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_84 ${l}`)
  }
})

test('v1.9.5 (news_83) is now index 1, dated 2026-12-03, newer than 1.9.4 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_83')
  assert.ok(vNum('1.9.5') > vNum('1.9.4')) // the fifth 1.9 patch sorts after the fourth
  assert.equal(b.v, '1.9.5')
  assert.equal(b.date, '2026-12-03')
  assert.ok(!b.big, 'not big: server-side care lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.9.5')
  assert.equal(older('1.9.5'), '1.9.4')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_83'))
    assert.equal(list.length, 1, `news_83 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_83 ${l}`)
  }
})

test('v1.9.4 (news_82) is now index 1, dated 2026-12-03, newer than 1.9.3 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_82')
  assert.ok(vNum('1.9.4') > vNum('1.9.3')) // the fourth 1.9 patch sorts after the third
  assert.equal(b.v, '1.9.4')
  assert.equal(b.date, '2026-12-03')
  assert.ok(!b.big, 'not big: a clearer catalog message and small fixes light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.9.4')
  assert.equal(older('1.9.4'), '1.9.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_82'))
    assert.equal(list.length, 1, `news_82 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_82 ${l}`)
  }
})

test('v1.9.3 (news_81) is now index 1, dated 2026-12-02, newer than 1.9.2 (numeric), not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_81')
  assert.ok(vNum('1.9.3') > vNum('1.9.2')) // the third 1.9 patch sorts after the second
  assert.equal(b.v, '1.9.3')
  assert.equal(b.date, '2026-12-02')
  assert.ok(!b.big, 'not big: clearer switch-sheet icons light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.9.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_81'))
    assert.equal(list.length, 1, `news_81 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_81 ${l}`)
  }
})

test('v1.9.2 (news_80) is newer than 1.9.1 (numeric), dated 2026-12-02, not big, no sum, a one-row sheet pointing at Savings, one item in en, fr and es', () => {
  const b = entry('news_80')
  assert.ok(vNum('1.9.2') > vNum('1.9.1')) // the second 1.9 patch sorts after the first
  assert.equal(b.v, '1.9.2')
  assert.equal(b.date, '2026-12-02')
  assert.ok(!b.big, 'not big: Switch pool lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 1, 'the 1.9.2 big-update sheet, one row')
  assert.deepEqual(b.sheet.map((r) => r.icon), ['tabStake'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), ['stake'])
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_80'))
    assert.equal(list.length, 1, `news_80 ${l}`)
    assert.ok(list[0].includes(T[l]('tab_stake')), `news_80 ${l} names Savings`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_80 ${l}`)
  }
})

test('v1.9.1 (news_79) is newer than 1.9 (numeric), dated 2026-12-02, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_79')
  assert.ok(vNum('1.9.1') > vNum('1.9')) // the first 1.9 patch sorts after 1.9.0
  assert.equal(b.v, '1.9.1')
  assert.equal(b.date, '2026-12-02')
  assert.ok(!b.big, 'not big: the first-run refresh lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.9.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_79'))
    assert.equal(list.length, 1, `news_79 ${l}`)
    assert.ok(list[0].includes(`${T[l]('tab_more')} > ${T[l]('more_howto')}`), `news_79 ${l} writes the path More > How it works`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_79 ${l}`)
  }
})

test('v1.9 (news_78) is newer than 1.8.8 (numeric), dated 2026-12-02, not big, no sum, a one-row sheet opening the join sheet, one item in en, fr and es', () => {
  const b = entry('news_78')
  assert.ok(vNum('1.9') > vNum('1.8.8')) // 1.9.0 sorts after the last 1.8 patch
  assert.equal(b.v, '1.9')
  assert.equal(b.date, '2026-12-02')
  assert.ok(!b.big, 'not big: the leaderboards offer lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 1, 'the 1.9 big-update sheet, one row')
  assert.deepEqual(b.sheet.map((r) => r.icon), ['chart'])
  assert.deepEqual(b.sheet.map((r) => r.sheet || null), ['joinBoards']) // opens the join sheet, not a route
  assert.deepEqual(b.sheet.map((r) => r.go || null), [null])
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_78'))
    assert.equal(list.length, 1, `news_78 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_78 ${l}`)
  }
})

test('v1.8.8 (news_77) is newer than 1.8.7 (numeric), dated 2026-12-02, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_77')
  assert.ok(vNum('1.8.8') > vNum('1.8.7')) // the eighth 1.8 patch sorts after the seventh
  assert.equal(b.v, '1.8.8')
  assert.equal(b.date, '2026-12-02')
  assert.ok(!b.big, 'not big: one-tap open links light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.8.8')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_77'))
    assert.equal(list.length, 1, `news_77 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_77 ${l}`)
  }
})

test('v1.8.7 (news_76) is newer than 1.8.6 (numeric), dated 2026-12-02, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_76')
  assert.ok(vNum('1.8.7') > vNum('1.8.6')) // the seventh 1.8 patch sorts after the sixth
  assert.equal(b.v, '1.8.7')
  assert.equal(b.date, '2026-12-02')
  assert.ok(!b.big, 'not big: the iStore logo lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.8.7')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_76'))
    assert.equal(list.length, 1, `news_76 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_76 ${l}`)
  }
})

test('v1.8.6 (news_75) is newer than 1.8.5 (numeric), dated 2026-12-02, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_75')
  assert.ok(vNum('1.8.6') > vNum('1.8.5')) // the sixth 1.8 patch sorts after the fifth
  assert.equal(b.v, '1.8.6')
  assert.equal(b.date, '2026-12-02')
  assert.ok(!b.big, 'not big: the Mobile Legends logo lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.8.6')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_75'))
    assert.equal(list.length, 1, `news_75 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_75 ${l}`)
  }
})

test('v1.8.5 (news_74) is newer than 1.8.4 (numeric), dated 2026-12-02, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_74')
  assert.ok(vNum('1.8.5') > vNum('1.8.4')) // the fifth 1.8 patch sorts after the fourth
  assert.equal(b.v, '1.8.5')
  assert.equal(b.date, '2026-12-02')
  assert.ok(!b.big, 'not big: pictures and logos light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.8.5')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_74'))
    assert.equal(list.length, 1, `news_74 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_74 ${l}`)
  }
})

test('v1.8.4 (news_73) is newer than 1.8.3 (numeric), dated 2026-12-02, not big, no sum, a one-row sheet pointing at the catalog, one item in en, fr and es', () => {
  const b = entry('news_73')
  assert.ok(vNum('1.8.4') > vNum('1.8.3')) // the fourth 1.8 patch sorts after the third
  assert.equal(b.v, '1.8.4')
  assert.equal(b.date, '2026-12-02')
  assert.ok(!b.big, 'not big: 15 new brands light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 1, 'the 1.8.4 big-update sheet, one row')
  assert.deepEqual(b.sheet.map((r) => r.icon), ['bag'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), ['catalog'])
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_73'))
    assert.equal(list.length, 1, `news_73 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_73 ${l}`)
  }
})

test('v1.8.3 (news_72) is newer than 1.8.2 (numeric), dated 2026-11-27, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_72')
  assert.ok(vNum('1.8.3') > vNum('1.8.2')) // the third 1.8 patch sorts after the second
  assert.equal(b.v, '1.8.3')
  assert.equal(b.date, '2026-11-27')
  assert.ok(!b.big, 'not big: shorter, translated plan labels light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.8.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_72'))
    assert.equal(list.length, 1, `news_72 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_72 ${l}`)
  }
})

test('v1.8.2 (news_71) is newer than 1.8.1 (numeric), dated 2026-11-27, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_71')
  assert.ok(vNum('1.8.2') > vNum('1.8.1')) // the second 1.8 patch sorts after the first
  assert.equal(b.v, '1.8.2')
  assert.equal(b.date, '2026-11-27')
  assert.ok(!b.big, 'not big: brand colours for the AI & Tools cards light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.8.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_71'))
    assert.equal(list.length, 1, `news_71 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_71 ${l}`)
  }
})

test('v1.8.1 (news_70) is newer than 1.8 (numeric), dated 2026-11-27, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_70')
  assert.ok(vNum('1.8.1') > vNum('1.8')) // the first 1.8 patch sorts after 1.8.0
  assert.equal(b.v, '1.8.1')
  assert.equal(b.date, '2026-11-27')
  assert.ok(!b.big, 'not big: slides, logos and a rename light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.8.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_70'))
    assert.equal(list.length, 1, `news_70 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_70 ${l}`)
  }
})

test('v1.8 (news_69) is the app version before this (1.8.0 shown as 1.8), dated 2026-11-27, newer than 1.7.12 (numeric), not big, no sum, a one-row sheet pointing at the catalog, one item in en, fr and es', () => {
  const b = entry('news_69')
  assert.ok(vNum('1.8') > vNum('1.7.12')) // 1.8.0 sorts after the last 1.7 patch
  assert.equal(b.v, '1.8')
  assert.equal(b.date, '2026-11-27')
  assert.ok(!b.big, 'not big: a new category lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 1, 'the 1.8 big-update sheet, one row')
  assert.deepEqual(b.sheet.map((r) => r.icon), ['bag'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), ['catalog'])
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_69'))
    assert.equal(list.length, 1, `news_69 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_69 ${l}`)
  }
})

test('v1.7.12 (news_68) is newer than 1.7.11 (numeric), dated 2026-11-27, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_68')
  assert.ok(vNum('1.7.12') > vNum('1.7.11')) // two-digit patch: numeric, not string compare
  assert.equal(b.v, '1.7.12')
  assert.equal(b.date, '2026-11-27')
  assert.ok(!b.big, 'not big: the Global-by-level change lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.7.12')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_68'))
    assert.equal(list.length, 1, `news_68 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_68 ${l}`)
  }
})

test('v1.7.11 (news_67) is newer than 1.7.10 (numeric), dated 2026-11-27, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_67')
  assert.ok(vNum('1.7.11') > vNum('1.7.10')) // two-digit patch: numeric, not string compare
  assert.equal(b.v, '1.7.11')
  assert.equal(b.date, '2026-11-27')
  assert.ok(!b.big, 'not big: linking a second address lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.7.11')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_67'))
    assert.equal(list.length, 1, `news_67 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_67 ${l}`)
  }
})

test('v1.7.10 (news_66) is newer than 1.7.9 (numeric), dated 2026-11-27, not big, no sum, no sheet, two items in en, fr and es', () => {
  const b = entry('news_66')
  assert.ok(vNum('1.7.10') > vNum('1.7.9')) // two-digit patch: numeric, not string compare
  assert.equal(b.v, '1.7.10')
  assert.equal(b.date, '2026-11-27')
  assert.ok(!b.big, 'not big: the leaderboard change lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.7.10')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_66'))
    assert.equal(list.length, 2, `news_66 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_66 ${l}`)
  }
})

test('v1.7.9 (news_65) is newer than 1.7.8 (numeric), dated 2026-11-27, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_65')
  assert.ok(vNum('1.7.9') > vNum('1.7.8'))
  assert.equal(b.v, '1.7.9')
  assert.equal(b.date, '2026-11-27')
  assert.ok(!b.big, 'not big: a leaderboard tie fix lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.7.9')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_65'))
    assert.equal(list.length, 1, `news_65 ${l}`)
    assert.ok(list[0].includes(T[l]('board_title')), `news_65 ${l} names Leaderboards`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_65 ${l}`)
  }
})

test('v1.7.8 (news_64) is newer than 1.7.7 (numeric), dated 2026-11-23, not big, no sum, no sheet, three items in en, fr and es', () => {
  const b = entry('news_64')
  assert.ok(vNum('1.7.8') > vNum('1.7.7'))
  assert.equal(b.v, '1.7.8')
  assert.equal(b.date, '2026-11-23')
  assert.ok(!b.big, 'not big: three small display fixes light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.7.8')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_64'))
    assert.equal(list.length, 3, `news_64 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_64 ${l}`)
  }
})

test('v1.7.7 (news_63) is newer than 1.7.6 (numeric), dated 2026-11-22, not big, no sum, carries a two-row sheet (eye to profile, sparkle), four items in en, fr and es', () => {
  const b = entry('news_63')
  assert.ok(vNum('1.7.7') > vNum('1.7.6'))
  assert.equal(b.v, '1.7.7')
  assert.equal(b.date, '2026-11-22')
  assert.ok(!b.big, 'not big: the View as pill, the frame sweep and Citrus light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 2, 'the 1.7.7 big-update sheet, two rows')
  assert.deepEqual(b.sheet.map((r) => r.icon), ['eye', 'sparkle'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), ['profile', null])
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_63'))
    assert.equal(list.length, 4, `news_63 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_63 ${l}`)
  }
})

test('v1.7.6 (news_62) is newer than 1.7.5 (numeric), dated 2026-11-22, not big, no sum, no sheet (an improvement), two items in en, fr and es', () => {
  const b = entry('news_62')
  assert.ok(vNum('1.7.6') > vNum('1.7.5'))
  assert.equal(b.v, '1.7.6')
  assert.equal(b.date, '2026-11-22')
  assert.ok(!b.big, 'not big: a gift value and gift totals light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.7.6')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_62'))
    assert.equal(list.length, 2, `news_62 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_62 ${l}`)
  }
})

test('v1.7.5 (news_61) is newer than 1.7.4 (numeric), dated 2026-11-22, not big, no sum, no sheet (a look change), one item in en, fr and es', () => {
  const b = entry('news_61')
  assert.ok(vNum('1.7.5') > vNum('1.7.4'))
  assert.equal(b.v, '1.7.5')
  assert.equal(b.date, '2026-11-22')
  assert.ok(!b.big, 'not big: brand photos on the cards light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.7.5')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_61'))
    assert.equal(list.length, 1, `news_61 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_61 ${l}`)
  }
})

test('v1.7.4 (news_60) is newer than 1.7.3 (numeric), dated 2026-11-22, not big, no sum, carries a one-row sheet (gift), one item in en, fr and es', () => {
  const b = entry('news_60')
  assert.ok(vNum('1.7.4') > vNum('1.7.3'))
  assert.equal(b.v, '1.7.4')
  assert.equal(b.date, '2026-11-22')
  assert.ok(!b.big, 'not big: gifting your own goal lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 1, 'the 1.7.4 big-update sheet, one row')
  assert.deepEqual(b.sheet.map((r) => r.icon), ['gift'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), [null])
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_60'))
    assert.equal(list.length, 1, `news_60 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_60 ${l}`)
  }
})

test('v1.7.3 (news_59) is newer than 1.7.2 (numeric), dated 2026-11-21, not big, no sum, carries a one-row sheet (shield), one item in en, fr and es', () => {
  const b = entry('news_59')
  assert.ok(vNum('1.7.3') > vNum('1.7.2'))
  assert.equal(b.v, '1.7.3')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: sending a code in Dibs lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 1, 'the 1.7.3 big-update sheet, one row')
  assert.deepEqual(b.sheet.map((r) => r.icon), ['shield'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), [null])
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_59'))
    assert.equal(list.length, 1, `news_59 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_59 ${l}`)
  }
})

test('v1.7.2 (news_58) is newer than 1.7.1 (numeric), dated 2026-11-21, not big, no sum, carries a two-row sheet (gift, sparkle), two items in en, fr and es', () => {
  const b = entry('news_58')
  assert.ok(vNum('1.7.2') > vNum('1.7.1'))
  assert.equal(b.v, '1.7.2')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: the gift reveal and level banners light no More dot of their own')
  assert.ok(!b.sum)
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 2, 'the 1.7.2 big-update sheet, two rows')
  assert.deepEqual(b.sheet.map((r) => r.icon), ['gift', 'sparkle'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), [null, 'profile'])
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_58'))
    assert.equal(list.length, 2, `news_58 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_58 ${l}`)
  }
})

test('v1.7.1 (news_57) is newer than 1.7 (numeric), dated 2026-11-21, not big, no sum, carries a two-row sheet (gift, profile), two items in en, fr and es', () => {
  const b = entry('news_57')
  assert.ok(vNum('1.7.1') > vNum('1.7'))
  assert.equal(b.v, '1.7.1')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: the gift message and profile update lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 2, 'the 1.7.1 big-update sheet, two rows')
  assert.deepEqual(b.sheet.map((r) => r.icon), ['gift', 'tabProfile'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), [null, 'profile'])
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_57'))
    assert.equal(list.length, 2, `news_57 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_57 ${l}`)
  }
})

test('v1.7 (news_56) is newer than 1.6.3 (numeric), dated 2026-11-21, not big, no sum, carries a one-row sheet, one item in en, fr and es', () => {
  const b = entry('news_56')
  assert.ok(vNum('1.7') > vNum('1.6.3'))
  assert.equal(b.v, '1.7')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: the leaderboards update lights no More dot of its own')
  assert.ok(!b.sum)
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 1, 'the 1.7 big-update sheet, one row')
  assert.deepEqual(b.sheet.map((r) => r.icon), ['chart'])
  assert.deepEqual(b.sheet.map((r) => r.go || null), ['profile'])
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_56'))
    assert.equal(list.length, 1, `news_56 ${l}`)
    assert.ok(list[0].includes(T[l]('board_title')), `news_56 ${l} names Leaderboards`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_56 ${l}`)
  }
})

test('v1.6.3 (news_55) is newer than 1.6.2 (numeric), dated 2026-11-21, not big, no sum, no sheet, four items in en, fr and es', () => {
  const b = entry('news_55')
  assert.ok(vNum('1.6.3') > vNum('1.6.2'))
  assert.equal(b.v, '1.6.3')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: the small fixes get no dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.6.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_55'))
    assert.equal(list.length, 4, `news_55 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_55 ${l}`)
  }
})

test('v1.6.2 (news_54) is newer than 1.6.1 (numeric), dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  const b = entry('news_54')
  assert.ok(vNum('1.6.2') > vNum('1.6.1'))
  assert.equal(b.v, '1.6.2')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: the release notes get no dot of their own')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet of its own for 1.6.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_54'))
    assert.equal(list.length, 3, `news_54 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_54 ${l}`)
  }
})

test('v1.6.1 (news_53) is newer than 1.6 (numeric), dated 2026-11-21, not big, no sum, no sheet, one item naming the Electronics brands and Bolt in en, fr and es', () => {
  const b = entry('news_53')
  assert.ok(vNum('1.6.1') > vNum('1.6'))
  assert.equal(b.v, '1.6.1')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: new Home pictures get no dot')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.6.1')
  const names = { en: 'Electronics', fr: 'électronique', es: 'electrónica' }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_53'))
    assert.equal(list.length, 1, `news_53 ${l}`)
    assert.ok(list[0].includes(names[l]), `news_53 ${l} names Electronics`)
    assert.ok(list[0].includes('Bolt'), `news_53 ${l} names Bolt`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_53 ${l}`)
  }
})

test('v1.6 (news_52) carries the big-update sheet (v1.6.2), newer than 1.5.2 (numeric), dated 2026-11-21, one item naming Electronics in en, fr and es', () => {
  const b = entry('news_52')
  assert.ok(vNum('1.6') > vNum('1.5.2'))
  assert.equal(b.v, '1.6')
  assert.equal(b.date, '2026-11-21')
  // v1.6.2: the sheet that never showed for 1.5 or 1.6 is put here, so the More dot (big) and the summary come with it.
  assert.equal(b.big, true, 'big: the news dot lights up')
  assert.equal(b.sum, 'news_sum_52')
  assert.ok(Array.isArray(b.sheet) && b.sheet.length === 3, 'the 1.6 big-update sheet, three rows')
  const summ = { en: 'Electronics, numbers about NIM and your choice of pool.', fr: 'Électronique, chiffres du NIM et choix du pool.', es: 'Electrónica, números sobre NIM y elección de pool.' }
  for (const l of ['en', 'fr', 'es']) assert.equal(T[l](b.sum), summ[l], `news_sum_52 ${l}`)
  const names = { en: 'Electronics', fr: 'Électronique', es: 'Electrónica' }
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_52'))
    assert.equal(list.length, 1, `news_52 ${l}`)
    assert.ok(list[0].includes(names[l]), `news_52 ${l} names Electronics`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_52 ${l}`)
  }
})

test('v1.5.2 (news_51) is newer than 1.5.1 (numeric), dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  const b = entry('news_51')
  assert.ok(vNum('1.5.2') > vNum('1.5.1'))
  assert.equal(b.v, '1.5.2')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: small display fixes get no dot')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.5.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_51'))
    assert.equal(list.length, 3, `news_51 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_51 ${l}`)
  }
})

test('v1.5.1 (news_50) is newer than 1.5 (numeric), dated 2026-11-21, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_50')
  assert.ok(vNum('1.5.1') > vNum('1.5'))
  assert.equal(b.v, '1.5.1')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: a display-only tweak gets no dot')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.5.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_50'))
    assert.equal(list.length, 1, `news_50 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_50 ${l}`)
  }
})

test('v1.5 (news_49) is newer than 1.4.4 (numeric), dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  const b = entry('news_49')
  assert.ok(vNum('1.5') > vNum('1.4.4'))
  assert.equal(b.v, '1.5')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: only new users see the picker, people who already stake get nothing to tap')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.5')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_49'))
    assert.equal(list.length, 3, `news_49 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_49 ${l}`)
  }
})

test('v1.4.4 (news_48) is newer than 1.4.3 (numeric), dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  const b = entry('news_48')
  assert.ok(vNum('1.4.4') > vNum('1.4.3'))
  assert.equal(b.v, '1.4.4')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: a small release gets no dot')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.4.4')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_48'))
    assert.equal(list.length, 3, `news_48 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_48 ${l}`)
  }
})

test('v1.4.3 (news_47) is newer than 1.4.2 (numeric), dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  const b = entry('news_47')
  assert.ok(vNum('1.4.3') > vNum('1.4.2'))
  assert.equal(b.v, '1.4.3')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: a small release gets no dot')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.4.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_47'))
    assert.equal(list.length, 3, `news_47 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_47 ${l}`)
  }
})

test('v1.4.2 (news_46) is newer than 1.4.1 (numeric), dated 2026-11-21, not big, no sum, no sheet, three items in en, fr and es', () => {
  const b = entry('news_46')
  assert.ok(vNum('1.4.2') > vNum('1.4.1'))
  assert.equal(b.v, '1.4.2')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: someone who already saw 1.4 gets no dot')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.4.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_46'))
    assert.equal(list.length, 3, `news_46 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_46 ${l}`)
  }
})

test('v1.4.1 (news_45) comes right after 1.4.2, dated 2026-11-21, not big, no sum, no sheet, four items in en, fr and es', () => {
  const b = entry('news_45')
  assert.ok(vNum('1.4.1') > vNum('1.4'))
  assert.equal(b.v, '1.4.1')
  assert.equal(b.date, '2026-11-21')
  assert.ok(!b.big, 'not big: someone who already saw 1.4 gets no dot')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.4.1')
  assert.equal(newer('1.4.1'), '1.4.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_45'))
    assert.equal(list.length, 4, `news_45 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_45 ${l}`)
  }
})

test('v1.4 (news_44) comes right after 1.4.1, dated 2026-11-20, big with a summary and a sheet, four items in en, fr and es', () => {
  const b = entry('news_44')
  assert.ok(vNum('1.4') > vNum('1.3.4'))
  assert.equal(b.v, '1.4')
  assert.equal(b.date, '2026-11-20')
  assert.equal(b.big, true, 'big: the news dot lights up')
  assert.equal(b.sum, 'news_sum_44')
  assert.equal(newer('1.4'), '1.4.1')
  const want = { en: 'Friends, a wishlist, and you choose what they see.', fr: 'Les amis, une liste de souhaits, et vous choisissez ce qu’ils voient.', es: 'Amigos, una lista de deseos, y tú eliges lo que ven.' }
  for (const l of ['en', 'fr', 'es']) {
    assert.equal(T[l](b.sum, { n: b.n }), want[l], l)
    const list = items(T[l]('news_44'))
    assert.equal(list.length, 4, `news_44 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_44 ${l}`)
  }
})

test('v1.3.4 (news_43) comes right after 1.4, then 1.3.3, dated 2026-11-20, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_43')
  assert.ok(vNum('1.3.4') > vNum('1.3.3'))
  assert.equal(b.v, '1.3.4')
  assert.equal(b.date, '2026-11-20')
  assert.ok(!b.big, 'not big: someone who already saw 1.3 gets no dot')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.3.4')
  assert.equal(newer('1.3.4'), '1.4')
  assert.equal(older('1.3.4'), '1.3.3')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_43'))
    assert.equal(list.length, 1, `news_43 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_43 ${l}`)
  }
})

test('v1.3.3 (news_42) comes right after 1.3.4, then 1.3.2, dated 2026-11-20, not big, no sum, no sheet, one item in en, fr and es', () => {
  const b = entry('news_42')
  assert.ok(vNum('1.3.3') > vNum('1.3.2'))
  assert.equal(b.v, '1.3.3')
  assert.equal(b.date, '2026-11-20')
  assert.ok(!b.big, 'not big: someone who already saw 1.3 gets no dot')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.3.3')
  assert.equal(newer('1.3.3'), '1.3.4')
  assert.equal(older('1.3.3'), '1.3.2')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_42'))
    assert.equal(list.length, 1, `news_42 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_42 ${l}`)
  }
})

test('v1.3.2 (news_41) comes right after 1.3.3, then 1.3.1, dated 2026-11-20, not big, no sum, no sheet, two items in en, fr and es', () => {
  const b = entry('news_41')
  assert.ok(vNum('1.3.2') > vNum('1.3.1'))
  assert.equal(b.v, '1.3.2')
  assert.equal(b.date, '2026-11-20')
  assert.ok(!b.big, 'not big: someone who already saw 1.3 gets no dot')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.3.2')
  assert.equal(newer('1.3.2'), '1.3.3')
  assert.equal(older('1.3.2'), '1.3.1')
  for (const l of ['en', 'fr', 'es']) {
    const list = items(T[l]('news_41'))
    assert.equal(list.length, 2, `news_41 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_41 ${l}`)
  }
})

test('v1.3.1 (news_40) comes right after 1.3.2, then 1.3, dated 2026-11-20, not big, no sum, no sheet, four items in en, fr and es', () => {
  const b = entry('news_40')
  assert.ok(vNum('1.3.1') > vNum('1.3'))
  assert.equal(b.v, '1.3.1')
  assert.equal(b.date, '2026-11-20')
  assert.ok(!b.big, 'not big: someone who already saw 1.3 gets no dot')
  assert.ok(!b.sum)
  assert.ok(!('sheet' in b), 'no big-update sheet for 1.3.1')
  assert.equal(newer('1.3.1'), '1.3.2')
  assert.equal(older('1.3.1'), '1.3')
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
  const b = entry('news_39')
  assert.ok(vNum('1.3') > vNum('1.2.11'))
  assert.equal(b.v, '1.3')
  assert.equal(b.date, '2026-11-20')
  assert.equal(b.big, true, 'big: the news dot lights up')
  assert.equal(b.sum, 'news_sum_39')
  assert.equal(newer('1.3'), '1.3.1')
  assert.equal(older('1.3'), '1.2.11')
  const want = { en: 'See your saving: Insights, a weekly recap and your month to share.', fr: 'Votre épargne en un coup d’œil : Statistiques, un bilan chaque semaine et votre mois à partager.', es: 'Tu ahorro de un vistazo: Estadísticas, un resumen cada semana y tu mes para compartir.' }
  for (const l of ['en', 'fr', 'es']) {
    assert.equal(T[l](b.sum, { n: b.n }), want[l], l)
    const list = items(T[l]('news_39'))
    assert.equal(list.length, 5, `news_39 ${l}`)
    for (const it of list) assert.ok(!it.replace(/Dibs!/g, '').includes('!') && !it.includes('—'), `news_39 ${l}`)
  }
})

// The big-update sheet (components/WhatsNewSheet.jsx) is driven by a release's optional `sheet` field (lib/news.js).
// This is the one place that counts them, so it is position-independent: it lists which releases carry a sheet, by version.
test('exactly twenty-one releases carry a sheet: 2.2, 2.1, 2.0.2, 2.0.1, 2.0, 1.11.1, 1.11, 1.10, 1.9.2, 1.9, 1.8.4, 1.8, 1.7.7, 1.7.4, 1.7.3, 1.7.2, 1.7.1, 1.7, 1.6, 1.4 and 1.3', () => {
  const withSheet = NEWS.filter((b) => 'sheet' in b)
  assert.deepEqual(withSheet.map((b) => b.v), ['2.2', '2.1', '2.0.2', '2.0.1', '2.0', '1.11.1', '1.11', '1.10', '1.9.2', '1.9', '1.8.4', '1.8', '1.7.7', '1.7.4', '1.7.3', '1.7.2', '1.7.1', '1.7', '1.6', '1.4', '1.3'])
  // 2.1 (news_102) is a one-row sheet: Get it now to the catalog (sparkle, no bolt icon in the set).
  const s21 = withSheet.find((b) => b.v === '2.1')
  assert.equal(s21.sheet.length, 1)
  assert.deepEqual(s21.sheet.map((r) => r.icon), ['sparkle'])
  assert.deepEqual(s21.sheet.map((r) => r.go || null), ['catalog'])
  // 2.0.2 (news_101) is a one-row sheet: the Collection to the collection page.
  const s202 = withSheet.find((b) => b.v === '2.0.2')
  assert.equal(s202.sheet.length, 1)
  assert.deepEqual(s202.sheet.map((r) => r.icon), ['gift'])
  assert.deepEqual(s202.sheet.map((r) => r.go || null), ['collection'])
  // 2.0.1 (news_100) is a two-row sheet: Pick your avatar to Profile, then the small-screen fit with no link.
  const s201 = withSheet.find((b) => b.v === '2.0.1')
  assert.equal(s201.sheet.length, 2)
  assert.deepEqual(s201.sheet.map((r) => r.icon), ['users', 'sparkle'])
  assert.deepEqual(s201.sheet.map((r) => r.go || null), ['profile', null])
  // 2.0 (news_99) is a hero sheet: three rows (a look row with no link, Meet Dib to Home, the monthly challenge to Profile).
  const s20 = withSheet.find((b) => b.v === '2.0')
  assert.equal(s20.hero, true)
  assert.equal(s20.sheet.length, 3)
  assert.deepEqual(s20.sheet.map((r) => r.icon), ['sparkle', 'heart', 'flag'])
  assert.deepEqual(s20.sheet.map((r) => r.go || null), [null, 'home', 'profile'])
  const s1111 = withSheet.find((b) => b.v === '1.11.1')
  assert.equal(s1111.sheet.length, 2)
  assert.deepEqual(s1111.sheet.map((r) => r.icon), ['calendar', 'gift'])
  assert.deepEqual(s1111.sheet.map((r) => r.go || null), [null, 'catalog'])
  const s111 = withSheet.find((b) => b.v === '1.11')
  assert.equal(s111.sheet.length, 2)
  assert.deepEqual(s111.sheet.map((r) => r.icon), ['bag', 'calendar'])
  assert.deepEqual(s111.sheet.map((r) => r.go || null), ['catalog', null])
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
  // 2.2 (news_119) is a one-row sheet: Chip in, to Home (gift icon).
  const s22 = withSheet.find((b) => b.v === '2.2')
  assert.equal(s22.sheet.length, 1)
  assert.deepEqual(s22.sheet.map((r) => r.icon), ['gift'])
  assert.deepEqual(s22.sheet.map((r) => r.go || null), ['home'])
  for (const b of withSheet.filter((x) => x.v !== '2.2' && x.v !== '2.1' && x.v !== '2.0.2' && x.v !== '2.0.1' && x.v !== '1.11.1' && x.v !== '1.11' && x.v !== '1.9.2' && x.v !== '1.9' && x.v !== '1.8.4' && x.v !== '1.8' && x.v !== '1.7' && x.v !== '1.7.1' && x.v !== '1.7.2' && x.v !== '1.7.3' && x.v !== '1.7.4' && x.v !== '1.7.7')) assert.equal(b.sheet.length, 3)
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
