// What's new, newest first: one block per release (v = the version pill; news_2 has none, its date is the header).
// Add one line here and its news_N string per release; a news_N holds one item per line ("\n"), same count in en/fr/es.
// Plain JS (no JSX) so node --test can load it; components/LegalText.jsx shows it, lib/newsSeen.js reads it.
// Optional on a release: big: true (important news: a dot on More and a bell on More > What's new until it is opened)
// and sum: the i18n key of a one-line summary shown on that row ({n} in it comes from the entry's n).
// Optional too: sheet, which drives the one-time big-update sheet (components/WhatsNewSheet.jsx, lib/bigUpdate.js), shown
// once when the app reaches a newer release that carries it. It is separate from `big` (which only lights the More dot).
//   sheet: up to three rows, each { icon, title, line, go? | sheet? }:
//     icon  a name from the Icon set in components/ui.jsx (gift, bulb, play, shield, bag, chart, ...)
//     title i18n key, about 24 characters; line i18n key, about 50 characters (en, fr and es, no em dash, no "!" but "Dibs!")
//     go    optional route name ('catalog', 'stake', ...) that adds a "Show me" link opening that screen
//     sheet optional app sheet to open instead of a route ('joinBoards'): "Show me" opens that sheet (App.jsx onSheet)
//   Write only things that are in the same release's What's new block. No `sheet` on a release = no sheet for it.
// Optional on a sheet-carrying release: hero: true, with title and dib (i18n keys). The sheet then leads with a waving
// Dib, the release's own title (Poppins 800) and Dib's line, instead of the generic "What's new in v{v}" head.
export const NEWS = [
  // v2.2.2 "Together, part 2": the owner can say thanks when a friend chips in, and sees who helped when a goal is ready.
  // Display and a small signed relay; no sheet, so no pop-up. A line in What's new only (not big, no More dot).
  { date: '2027-01-02', key: 'news_121', v: '2.2.2' },
  // v2.2.1 "resume checkout": a locked price survives leaving the payment screen (it waits on Home, one tap back to the
  // same price), and Nimiq Pay's "cannot start the Lightning payment" gets a clear message. No sheet, so no pop-up.
  { date: '2027-01-02', key: 'news_120', v: '2.2.1' },
  // v2.2 "Together": chip in to a friend's goal. The one-time sheet ships ahead of the version bump; bigSheetFor keeps it
  // hidden until the app reaches 2.2.0. Not big (no More dot): the sheet shows it, then a line in What's new.
  { date: '2026-12-29', key: 'news_119', v: '2.2', hero: true, title: 'bigup_22_title', dib: 'bigup_22_dib', sheet: [
    { icon: 'gift', title: 'bigup_22_1', line: 'bigup_22_1b', go: 'home' },
  ] },
  // v2.1.16: a smaller first step. A new goal can start with a little NIM (the Add field opens at a small start, never
  // above the wallet), and Home shows goals that have not started yet. No sheet (no pop-up).
  { date: '2026-12-28', key: 'news_118', v: '2.1.16' },
  // v2.1.15: a lighter Home when a card is unavailable. The goal card shows a compact strip instead of the full notice;
  // tapping it opens a sheet with the brand logo and the full card-issue options. Display only. No sheet (no pop-up).
  { date: '2026-12-27', key: 'news_117', v: '2.1.15' },
  // v2.1.14: sold-out cards no longer disappear. A product the shop reports out of stock (no packages) now shows greyed
  // as "Sold out for now" with Notify me, instead of being hidden as if the shop no longer sold it. No sheet (no pop-up).
  { date: '2026-12-27', key: 'news_116', v: '2.1.14' },
  // v2.1.13: Sold out for now + Notify me (sold-out cards show greyed as "Sold out for now" and can be watched; the app
  // tells you here when they are back). Display only, a sold-out card is never buyable. No sheet, so no pop-up.
  { date: '2026-12-27', key: 'news_115', v: '2.1.13' },
  // v2.1.12: holiday touches (a hat for the avatar, snow on Home, two holiday gift banners). Display only, off by date.
  // No sheet, so no pop-up: a small release gets a line in What's new, not a one-time sheet (same as the rest of 2.1.x).
  { date: '2026-12-25', key: 'news_114', v: '2.1.12' },
  // v2.1.11: two more checked pools on a first deposit (NimiqCafe Staking, and Nimiq Marketing Pool whose 0% fee shows an
  // "it may change" note). No sheet, so no pop-up.
  { date: '2026-12-24', key: 'news_113', v: '2.1.11' },
  // v2.1.10: a clearer Change pool button on the Savings tile (a bordered button with a swap icon). No sheet, so no pop-up.
  { date: '2026-12-23', key: 'news_112', v: '2.1.10' },
  // v2.1.9: the avatar you picked shows on the leaderboards, and the night opening screen fits. No sheet, so no pop-up.
  { date: '2026-12-23', key: 'news_111', v: '2.1.9' },
  // v2.1.8: the Change pool button is always available, and the picker shows which pools are active. No sheet (no pop-up).
  { date: '2026-12-23', key: 'news_110', v: '2.1.8' },
  // v2.1.7: sharing no longer gives XP. No sheet, so no pop-up; a line in What's new only.
  { date: '2026-12-22', key: 'news_109', v: '2.1.7' },
  // v2.1.6: the Global board lists every member, not just the top 5. No sheet, so no pop-up; a line in What's new only.
  { date: '2026-12-22', key: 'news_108', v: '2.1.6' },
  // v2.1.5: sharing a badge gives XP only when the share really goes through. No sheet, so no pop-up; a line in What's new only.
  { date: '2026-12-22', key: 'news_107', v: '2.1.5' },
  // v2.1.4: the opening screen stays a moment longer so Dib can be seen. No sheet, so no pop-up; a line in What's new only.
  { date: '2026-12-22', key: 'news_106', v: '2.1.4' },
  // v2.1.3: Home gets ready faster after the app opens (the catalogue and other servers no longer hold it up). No sheet, so no pop-up; a line in What's new only.
  { date: '2026-12-22', key: 'news_105', v: '2.1.3' },
  // v2.1.2: small fixes (History logos, the opening screen on every open, the help button). No sheet, so no pop-up; a line in What's new only.
  { date: '2026-12-21', key: 'news_104', v: '2.1.2' },
  // v2.1.1: small fixes (logos and icons line up). No sheet, so no pop-up; a line in What's new only.
  { date: '2026-12-21', key: 'news_103', v: '2.1.1' },
  // v2.1: Get it now (instant buy). A one-time sheet, one row (no bolt icon in the set, so sparkle); not big.
  { date: '2026-12-20', key: 'news_102', v: '2.1', sheet: [
    { icon: 'sparkle', title: 'gin_news_1', line: 'gin_news_1b', go: 'catalog' },
  ] },
  // v2.0.2: the Collection. A one-time sheet, one row; not big (the sheet shows it, no More dot).
  { date: '2026-12-18', key: 'news_101', v: '2.0.2', sheet: [
    { icon: 'gift', title: 'coll_news_1', line: 'coll_news_1b', go: 'collection' },
  ] },
  // v2.0.1: animal avatars and the small-screen fit. A one-time sheet, two rows; not big (the sheet shows it, no More dot).
  { date: '2026-12-18', key: 'news_100', v: '2.0.1', sheet: [
    { icon: 'users', title: 'avatar_news_1', line: 'avatar_news_1b', go: 'profile' },
    { icon: 'sparkle', title: 'avatar_news_2', line: 'avatar_news_2b' },
  ] },
  // v2.0: the sheet ships ahead of the version bump, so bigSheetFor keeps it hidden until the app reaches 2.0.0.
  { date: '2026-12-15', key: 'news_99', v: '2.0', hero: true, title: 'bigup_20_title', dib: 'bigup_20_dib', sheet: [
    { icon: 'sparkle', title: 'bigup_20_1', line: 'bigup_20_1b' },
    { icon: 'heart', title: 'bigup_20_2', line: 'bigup_20_2b', go: 'home' },
    { icon: 'flag', title: 'bigup_20_3', line: 'bigup_20_3b', go: 'profile' },
  ] },
  { date: '2026-12-11', key: 'news_98', v: '1.11.8' },
  { date: '2026-12-11', key: 'news_97', v: '1.11.7' },
  { date: '2026-12-11', key: 'news_96', v: '1.11.6' },
  { date: '2026-12-11', key: 'news_95', v: '1.11.5' },
  { date: '2026-12-11', key: 'news_94', v: '1.11.4' },
  { date: '2026-12-11', key: 'news_93', v: '1.11.3' },
  { date: '2026-12-11', key: 'news_92', v: '1.11.2' },
  { date: '2026-12-10', key: 'news_91', v: '1.11.1', sheet: [
    { icon: 'calendar', title: 'bigup_1111_1', line: 'bigup_1111_1b' },
    { icon: 'gift', title: 'bigup_1111_2', line: 'bigup_1111_2b', go: 'catalog' },
  ] },
  { date: '2026-12-08', key: 'news_90', v: '1.11', sheet: [
    { icon: 'bag', title: 'bigup_111_1', line: 'bigup_111_1b', go: 'catalog' },
    { icon: 'calendar', title: 'bigup_111_2', line: 'bigup_111_2b' },
  ] },
  { date: '2026-12-06', key: 'news_89', v: '1.10.3' },
  { date: '2026-12-05', key: 'news_88', v: '1.10.2' },
  { date: '2026-12-05', key: 'news_87', v: '1.10.1' },
  { date: '2026-12-04', key: 'news_86', v: '1.10', sheet: [
    { icon: 'sparkle', title: 'bigup_110_1', line: 'bigup_110_1b', go: 'poolRewards' },
    { icon: 'tabHistory', title: 'bigup_110_2', line: 'bigup_110_2b', go: 'history', focus: 'rewards' },
    { icon: 'chart', title: 'bigup_110_3', line: 'bigup_110_3b' },
  ] },
  { date: '2026-12-03', key: 'news_85', v: '1.9.7' },
  { date: '2026-12-03', key: 'news_84', v: '1.9.6' },
  { date: '2026-12-03', key: 'news_83', v: '1.9.5' },
  { date: '2026-12-03', key: 'news_82', v: '1.9.4' },
  { date: '2026-12-02', key: 'news_81', v: '1.9.3' },
  { date: '2026-12-02', key: 'news_80', v: '1.9.2', sheet: [
    { icon: 'tabStake', title: 'bigup_19_1', line: 'bigup_19_1b', go: 'stake' },
  ] },
  { date: '2026-12-02', key: 'news_79', v: '1.9.1' },
  { date: '2026-12-02', key: 'news_78', v: '1.9', sheet: [
    { icon: 'chart', title: 'bigup_190_1', line: 'bigup_190_1b', sheet: 'joinBoards' },
  ] },
  { date: '2026-12-02', key: 'news_77', v: '1.8.8' },
  { date: '2026-12-02', key: 'news_76', v: '1.8.7' },
  { date: '2026-12-02', key: 'news_75', v: '1.8.6' },
  { date: '2026-12-02', key: 'news_74', v: '1.8.5' },
  { date: '2026-12-02', key: 'news_73', v: '1.8.4', sheet: [
    { icon: 'bag', title: 'bigup_184_1', line: 'bigup_184_1b', go: 'catalog' },
  ] },
  { date: '2026-11-27', key: 'news_72', v: '1.8.3' },
  { date: '2026-11-27', key: 'news_71', v: '1.8.2' },
  { date: '2026-11-27', key: 'news_70', v: '1.8.1' },
  { date: '2026-11-27', key: 'news_69', v: '1.8', sheet: [
    { icon: 'bag', title: 'bigup_18_1', line: 'bigup_18_1b', go: 'catalog' },
  ] },
  { date: '2026-11-27', key: 'news_68', v: '1.7.12' },
  { date: '2026-11-27', key: 'news_67', v: '1.7.11' },
  { date: '2026-11-27', key: 'news_66', v: '1.7.10' },
  { date: '2026-11-27', key: 'news_65', v: '1.7.9' },
  { date: '2026-11-23', key: 'news_64', v: '1.7.8' },
  { date: '2026-11-22', key: 'news_63', v: '1.7.7', sheet: [
    { icon: 'eye', title: 'bigup_177_1', line: 'bigup_177_1b', go: 'profile' },
    { icon: 'sparkle', title: 'bigup_177_2', line: 'bigup_177_2b' },
  ] },
  { date: '2026-11-22', key: 'news_62', v: '1.7.6' },
  { date: '2026-11-22', key: 'news_61', v: '1.7.5' },
  { date: '2026-11-22', key: 'news_60', v: '1.7.4', sheet: [
    { icon: 'gift', title: 'bigup_174_1', line: 'bigup_174_1b' },
  ] },
  { date: '2026-11-21', key: 'news_59', v: '1.7.3', sheet: [
    { icon: 'shield', title: 'bigup_173_1', line: 'bigup_173_1b' },
  ] },
  { date: '2026-11-21', key: 'news_58', v: '1.7.2', sheet: [
    { icon: 'gift', title: 'bigup_172_1', line: 'bigup_172_1b' },
    { icon: 'sparkle', title: 'bigup_172_2', line: 'bigup_172_2b', go: 'profile' },
  ] },
  { date: '2026-11-21', key: 'news_57', v: '1.7.1', sheet: [
    { icon: 'gift', title: 'bigup_171_1', line: 'bigup_171_1b' },
    { icon: 'tabProfile', title: 'bigup_171_2', line: 'bigup_171_2b', go: 'profile' },
  ] },
  { date: '2026-11-21', key: 'news_56', v: '1.7', sheet: [
    { icon: 'chart', title: 'bigup_17_1', line: 'bigup_17_1b', go: 'profile' },
  ] },
  { date: '2026-11-21', key: 'news_55', v: '1.6.3' },
  { date: '2026-11-21', key: 'news_54', v: '1.6.2' },
  { date: '2026-11-21', key: 'news_53', v: '1.6.1' },
  { date: '2026-11-21', key: 'news_52', v: '1.6', big: true, sum: 'news_sum_52', sheet: [
    { icon: 'bag', title: 'bigup_16_1', line: 'bigup_16_1b', go: 'catalog' },
    { icon: 'bulb', title: 'bigup_16_2', line: 'bigup_16_2b', go: 'stake' },
    { icon: 'shield', title: 'bigup_16_3', line: 'bigup_16_3b' },
  ] },
  { date: '2026-11-21', key: 'news_51', v: '1.5.2' },
  { date: '2026-11-21', key: 'news_50', v: '1.5.1' },
  { date: '2026-11-21', key: 'news_49', v: '1.5' },
  { date: '2026-11-21', key: 'news_48', v: '1.4.4' },
  { date: '2026-11-21', key: 'news_47', v: '1.4.3' },
  { date: '2026-11-21', key: 'news_46', v: '1.4.2' },
  { date: '2026-11-21', key: 'news_45', v: '1.4.1' },
  { date: '2026-11-20', key: 'news_44', v: '1.4', big: true, sum: 'news_sum_44', sheet: [
    { icon: 'users', title: 'bigup_14_1', line: 'bigup_14_1b', go: 'profile' },
    { icon: 'eye', title: 'bigup_14_2', line: 'bigup_14_2b' },
    { icon: 'heart', title: 'bigup_14_3', line: 'bigup_14_3b', go: 'catalog' },
  ] },
  { date: '2026-11-20', key: 'news_43', v: '1.3.4' },
  { date: '2026-11-20', key: 'news_42', v: '1.3.3' },
  { date: '2026-11-20', key: 'news_41', v: '1.3.2' },
  { date: '2026-11-20', key: 'news_40', v: '1.3.1' },
  { date: '2026-11-20', key: 'news_39', v: '1.3', big: true, sum: 'news_sum_39', sheet: [
    { icon: 'chart', title: 'bigup_13_1', line: 'bigup_13_1b', go: 'insights' },
    { icon: 'bell', title: 'bigup_13_2', line: 'bigup_13_2b', go: 'home' },
    { icon: 'share', title: 'bigup_13_3', line: 'bigup_13_3b' },
  ] },
  { date: '2026-11-15', key: 'news_38', v: '1.2.11' },
  { date: '2026-11-15', key: 'news_37', v: '1.2.10' },
  { date: '2026-11-15', key: 'news_36', v: '1.2.9' },
  { date: '2026-11-15', key: 'news_35', v: '1.2.8' },
  { date: '2026-11-15', key: 'news_34', v: '1.2.7' },
  { date: '2026-11-15', key: 'news_33', v: '1.2.6' },
  { date: '2026-11-15', key: 'news_32', v: '1.2.5' },
  { date: '2026-11-14', key: 'news_31', v: '1.2.4' },
  { date: '2026-11-14', key: 'news_30', v: '1.2.3' },
  { date: '2026-11-14', key: 'news_29', v: '1.2.2' },
  { date: '2026-11-14', key: 'news_28', v: '1.2.1' },
  { date: '2026-11-14', key: 'news_27', v: '1.2', big: true, sum: 'news_sum_27' },
  { date: '2026-11-13', key: 'news_26', v: '1.1.13' },
  { date: '2026-11-13', key: 'news_25', v: '1.1.12' },
  { date: '2026-11-13', key: 'news_24', v: '1.1.11' },
  { date: '2026-11-13', key: 'news_23', v: '1.1.10' },
  { date: '2026-11-13', key: 'news_22', v: '1.1.9', big: true, sum: 'news_sum_22' },
  { date: '2026-11-13', key: 'news_21', v: '1.1.8' },
  { date: '2026-11-13', key: 'news_20', v: '1.1.7' },
  { date: '2026-11-13', key: 'news_19', v: '1.1.6' },
  { date: '2026-11-13', key: 'news_18', v: '1.1.5' },
  { date: '2026-11-13', key: 'news_17', v: '1.1.4' },
  { date: '2026-11-13', key: 'news_16', v: '1.1.3' },
  { date: '2026-11-13', key: 'news_15', v: '1.1.2' },
  { date: '2026-11-13', key: 'news_14', v: '1.1.1' },
  { date: '2026-11-13', key: 'news_13', v: '1.1', big: true, sum: 'news_sum_13', n: 5 },
  { date: '2026-11-12', key: 'news_12', v: '1.0.10' },
  { date: '2026-11-12', key: 'news_11', v: '1.0.9' },
  { date: '2026-11-12', key: 'news_9', v: '1.0.8' },
  { date: '2026-11-12', key: 'news_8', v: '1.0.7' },
  { date: '2026-11-12', key: 'news_7', v: '1.0.6' },
  { date: '2026-11-12', key: 'news_10', v: '1.0.5' },
  { date: '2026-11-12', key: 'news_6', v: '1.0.4' },
  { date: '2026-11-12', key: 'news_5', v: '1.0.3' },
  { date: '2026-11-11', key: 'news_4', v: '1.0.2' },
  { date: '2026-11-11', key: 'news_3', v: '1.0.1' },
  { date: '2026-11-10', key: 'news_1', v: '1.0' },
  { date: '2026-11-09', key: 'news_2' },
]
