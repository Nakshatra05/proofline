import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto'

const workspacePattern = /^[a-z0-9][a-z0-9-]{0,61}$/
const keyFor = key => createHash('sha256').update('proofline-zendesk-oauth-v1:' + key).digest()
const problem = (message, status = 400) => Object.assign(Error(message), { status })
const cookieName = 'pl_zendesk'
const stateCookie = 'pl_zendesk_state'

function seal(payload, kind, key) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFor(key), iv)
  cipher.setAAD(Buffer.from(kind))
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url')
}

function unseal(value, kind, key, now = Date.now()) {
  if (!value || !key) return null
  try {
    const buffer = Buffer.from(value, 'base64url')
    const decipher = createDecipheriv('aes-256-gcm', keyFor(key), buffer.subarray(0, 12))
    decipher.setAAD(Buffer.from(kind))
    decipher.setAuthTag(buffer.subarray(12, 28))
    const payload = JSON.parse(Buffer.concat([decipher.update(buffer.subarray(28)), decipher.final()]))
    return payload.expiry > now ? payload : null
  } catch { return null }
}

function readCookie(req, name) {
  return String(req.headers.cookie ?? '').split(';').map(part => part.trim())
    .find(part => part.startsWith(name + '='))?.slice(name.length + 1)
}

const cookie = (name, value, age, settings) => name + '=' + value +
  '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age +
  (settings.redirect.startsWith('https:') ? '; Secure' : '')

export function zendeskSettings(environment = process.env) {
  const { ZENDESK_CLIENT_ID: id, ZENDESK_CLIENT_SECRET: secret, ZENDESK_REDIRECT_URI: redirect } = environment
  if (!id || !secret || !redirect) return null
  const uri = new URL(redirect)
  if (uri.pathname !== '/api/zendesk-callback' || uri.hash || uri.search ||
    (uri.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(uri.hostname))) {
    throw Error('ZENDESK_REDIRECT_URI must point to /api/zendesk-callback on this app.')
  }
  return { id, secret, redirect }
}

export function zendeskSession(req, key) {
  return unseal(readCookie(req, cookieName), 'session', key)
}

export function authorizeZendesk(workspace, settings, key, now = Date.now()) {
  if (!settings) throw problem('The Zendesk OAuth app has not been configured on this deployment.', 503)
  const name = String(workspace ?? '').trim().toLowerCase()
  if (!workspacePattern.test(name)) throw problem('Enter your Zendesk sandbox subdomain.')
  const state = randomBytes(24).toString('base64url')
  const verifier = randomBytes(32).toString('base64url')
  const url = new URL('https://' + name + '.zendesk.com/oauth/authorizations/new')
  url.search = new URLSearchParams({
    response_type: 'code', client_id: settings.id, redirect_uri: settings.redirect,
    scope: 'read', state, code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  })
  return {
    url: url.href,
    cookie: cookie(stateCookie, seal({ name, state, verifier, expiry: now + 600000 }, 'state', key), 600, settings),
  }
}

export async function completeZendesk(req, settings, key, fetcher = fetch, now = Date.now()) {
  const url = new URL(req.url, 'http://localhost')
  const state = url.searchParams.get('state')
  const code = url.searchParams.get('code')
  const saved = unseal(readCookie(req, stateCookie), 'state', key, now)
  if (!settings || !saved || !code || !state || state.length !== saved.state.length ||
    !timingSafeEqual(Buffer.from(state), Buffer.from(saved.state))) {
    throw problem('Zendesk authorization expired or did not match. Reconnect from the workspace.', 403)
  }
  const response = await fetcher('https://' + saved.name + '.zendesk.com/oauth/tokens', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code', client_id: settings.id, client_secret: settings.secret,
      redirect_uri: settings.redirect, code, code_verifier: saved.verifier, scope: 'read', expires_in: '3600',
    }),
  })
  if (!response.ok) throw problem('Zendesk did not grant read access.', 502)
  const { access_token: token, expires_in: expiresIn } = await response.json()
  if (typeof token !== 'string' || !token || token.length > 4096) throw problem('Zendesk returned no access token.', 502)
  const age = Math.min(3600, Number(expiresIn) || 3600)
  if (age <= 0) throw problem('Zendesk returned an expired access token.', 502)
  return [
    cookie(cookieName, seal({ workspace: saved.name, token, expiry: now + age * 1000 }, 'session', key), age, settings),
    cookie(stateCookie, '', 0, settings),
  ]
}
