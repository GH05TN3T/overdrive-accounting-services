import { adminEmails } from '../config.js'
import { safeEqual } from '../lib/crypto.js'
import { HttpError } from '../lib/http.js'
import { adminConfigIsStrong, adminFingerprint, readSession } from '../lib/sessions.js'

export async function currentAdmin(request, env) {
  if (!adminConfigIsStrong(env)) return null
  const session = await readSession(request, env, 'admin')
  if (!session || !adminEmails(env).includes(session.email)) return null
  return (await safeEqual(session.fingerprint, await adminFingerprint(env))) ? session.email : null
}

export async function currentClient(request, env) {
  const session = await readSession(request, env, 'client')
  if (!session) return null
  const user = await env.DB.prepare('SELECT password_hash FROM client_users WHERE email = ?').bind(session.email).first()
  return user && (await safeEqual(session.fingerprint, user.password_hash)) ? session.email : null
}

export function requireDatabase(env) {
  if (!env.DB) throw new HttpError(503, 'Cloudflare D1 is not connected yet.')
}

export function requireStorage(env) {
  if (!env.DB || !env.DOCUMENTS) throw new HttpError(503, 'Cloudflare D1 and R2 are not connected yet.')
}

export async function requireAdmin(request, env) {
  requireDatabase(env)
  const email = await currentAdmin(request, env)
  if (!email) throw new HttpError(401, 'Admin authentication required.')
  return email
}

export async function requireClient(request, env) {
  requireDatabase(env)
  const email = await currentClient(request, env)
  if (!email) throw new HttpError(401, 'Client authentication required.')
  return email
}
