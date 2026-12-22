// Calls to our own server. The server holds the Bitrefill credentials and the invoice tokens.
import { config } from './config.js'

import { simulated } from './errors.js'

// Server error contract: { error, message } with error = an ErrorKey, or free text (old server).
const BY_STATUS = { 409: 'SHOP_OUT_OF_STOCK', 429: 'RATE_LIMIT', 501: 'NO_CREDENTIALS', 503: 'SHOP_LIMIT' }

async function call(path, opts = {}) {
  if (path === '/redeem') simulated('invoice')
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 8000)
  let r
  try {
    r = await fetch(`${config.apiUrl}/api${path}`, { ...opts, headers: { 'content-type': 'application/json', ...opts.headers }, signal: ctl.signal })
  } catch (e) {
    const err = new Error(e.message); err.apiError = 'SRV_DOWN'; throw err
  } finally { clearTimeout(timer) }
  const body = await r.json().catch(() => ({}))
  if (!r.ok) {
    const err = new Error(body.message || body.error || `HTTP ${r.status}`)
    err.apiError = /^[A-Z_]+$/.test(body.error || '') ? body.error : BY_STATUS[r.status] || (r.status >= 500 ? 'SRV_DOWN' : 'GENERIC')
    throw err
  }
  return body
}

// Wake the orders server early (2.1.3): a light /api/health during the Connect sheet, so the catalogue is warm by the
// time the user opens it. Fire and forget: it never throws and never blocks Home becoming fresh.
export const warmServer = () => call('/health').catch(() => {})

export const api = {
  health: () => call('/health'),
  catalog: (preview = false) => call(preview ? '/catalog?preview=1' : '/catalog'),
  // -> { orderId, orderToken, invoice, sats, usd, expiresAt }. orderToken is needed to read the order later.
  createOrder: (itemId, email) => call('/redeem', { method: 'POST', body: JSON.stringify({ itemId, email }) }),
  // -> { status, code }
  order: (orderId, token) => call(`/orders/${encodeURIComponent(orderId)}`, { headers: { 'x-order-token': token || '' } }),
}
