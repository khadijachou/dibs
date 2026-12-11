// platform.js isIOS: real user agent strings for each device, plus plain in-app WebView UAs (the repo has no captured
// Nimiq Pay UA, so these are the generic Android and iOS WebView shapes). The iPad-as-Macintosh case needs a touch count.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isIOS } from './platform.js'

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 15_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1',
  ipod: 'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1',
  // iPadOS 13+ reports itself as a desktop Mac; a touch screen (maxTouchPoints > 1) is the tell.
  ipadDesktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Safari/605.1.15',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Safari/605.1.15',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
  desktopChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:126.0) Gecko/20100101 Firefox/126.0',
  // Plain in-app WebView shapes (no captured Nimiq Pay UA in the repo): Android adds "; wv)", iOS keeps the Mobile tag.
  androidWebView: 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  iosWebView: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
}

test('true for iPhone, iPad and iPod', () => {
  assert.equal(isIOS(UA.iphone, 0), true)
  assert.equal(isIOS(UA.ipad, 5), true)
  assert.equal(isIOS(UA.ipod, 0), true)
})

test('true for an iPad that reports Macintosh with a touch screen', () => {
  assert.equal(isIOS(UA.ipadDesktop, 5), true)
})

test('false for a real Mac (Macintosh, no touch)', () => {
  assert.equal(isIOS(UA.macSafari, 0), false)
  assert.equal(isIOS(UA.ipadDesktop, 0), false) // same UA, but a desktop Mac reports 0 touch points
  assert.equal(isIOS(UA.ipadDesktop, 1), false) // a single touch point is not a touch screen
})

test('false for Android (Chrome and in-app WebView) and desktop Chrome and Firefox', () => {
  assert.equal(isIOS(UA.androidChrome, 0), false)
  assert.equal(isIOS(UA.androidWebView, 5), false) // a touch screen must not flip Android to iOS
  assert.equal(isIOS(UA.desktopChrome, 0), false)
  assert.equal(isIOS(UA.firefox, 0), false)
})

test('true for an iOS in-app WebView', () => {
  assert.equal(isIOS(UA.iosWebView, 5), true)
})

test('safe with a missing or odd user agent', () => {
  assert.equal(isIOS(undefined, undefined), false)
  assert.equal(isIOS('', 0), false)
  assert.equal(isIOS(null, 9), false)
})
