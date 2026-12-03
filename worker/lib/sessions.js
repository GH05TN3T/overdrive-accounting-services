import { hmacHex, randomHex, sha256 } from './crypto.js'

const SESSION_SECONDS = 8 * 60 * 60

const MIN_ADMIN_PASSWORD_LENGTH = 12

const MIN_SESSION_SECRET_LENGTH = 32

export function adminConfigIsStrong(env) {
  return (
    String(env.ADMIN_PASSWORD || '').length >= MIN_ADMIN_PASSWORD_LENGTH &&
    String(env.ADMIN_SESSION_SECRET || '').length >= MIN_SESSION_SECRET_LENGTH
  )
}

// Changes whenever the admin password or secret changes, which revokes old sessions.
export function adminFingerprint(env) {
  return hmacHex(env.ADMIN_SESSION_SECRET, env.ADMIN_PASSWORD)
}

const COOKIE_NAMES = { admin: '__Host-overdrive_admin', client: '__Host-overdrive_client' }

function sessionCookie(kind, value, maxAge) {
  return `${COOKIE_NAMES[kind]}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`
}

function sessionToken(request, kind) {
  const prefix = `${COOKIE_NAMES[kind]}=`
  const match = (request.headers.get('Cookie') || '')
    .split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(prefix))
  const token = match ? match.slice(prefix.length) : ''
  return /^[0-9a-f]{64}$/.test(token) ? token : ''
}

export async function createSession(env, kind, email, fingerprint) {
  const token = randomHex(32)
  const now = Math.floor(Date.now() / 1000)
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run()
  // Only a hash is stored, so a database leak does not expose usable sessions.
  await env.DB.prepare('INSERT INTO sessions (token_hash, kind, email, fingerprint, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256(token), kind, email, fingerprint, now + SESSION_SECONDS)
    .run()
  return sessionCookie(kind, token, SESSION_SECONDS)
}

export async function readSession(request, env, kind) {
  const token = sessionToken(request, kind)
  if (!token || !env.DB) return null
  return env.DB.prepare('SELECT email, fingerprint FROM sessions WHERE token_hash = ? AND kind = ? AND expires_at > ?')
    .bind(await sha256(token), kind, Math.floor(Date.now() / 1000))
    .first()
}

export async function destroySession(request, env, kind) {
  const token = sessionToken(request, kind)
  if (token && env.DB)
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ? AND kind = ?')
      .bind(await sha256(token), kind)
      .run()
  return sessionCookie(kind, '', 0)
}
