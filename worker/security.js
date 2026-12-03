const encoder = new TextEncoder()

const SESSION_SECONDS = 8 * 60 * 60
const MIN_ADMIN_PASSWORD_LENGTH = 12
const MIN_SESSION_SECRET_LENGTH = 32
// Maximum PBKDF2 iteration count supported by the Workers runtime.
const PBKDF2_ITERATIONS = 100000

const PAGE_CSP = [
  "default-src 'self'",
  "img-src 'self' data: https://overdriveaccountingservices.com https://lh3.googleusercontent.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "script-src 'self' https://challenges.cloudflare.com",
  "connect-src 'self' https://challenges.cloudflare.com",
  'frame-src https://challenges.cloudflare.com',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Security-Policy': API_CSP, ...extraHeaders } })
}

export function isLocalRequest(request) {
  const { hostname } = new URL(request.url)
  return hostname === 'localhost' || hostname === '127.0.0.1'
}

export function withSecurityHeaders(request, response) {
  const headers = new Headers(response.headers)
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()')
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  headers.set('X-Permitted-Cross-Domain-Policies', 'none')
  if (!isLocalRequest(request)) headers.set('Strict-Transport-Security', 'max-age=31536000')
  if (!headers.has('Content-Security-Policy')) headers.set('Content-Security-Policy', PAGE_CSP)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

// State-changing requests must prove they come from this site.
export function isSameOrigin(request) {
  const origin = request.headers.get('Origin')
  if (origin) return origin === new URL(request.url).origin
  return request.headers.get('Sec-Fetch-Site') === 'same-origin'
}

export function clientIp(request) {
  return request.headers.get('CF-Connecting-IP') || 'unknown'
}

export async function enforceRateLimit(request, env, binding, key) {
  const limiter = env[binding]
  if (!limiter) {
    if (isLocalRequest(request)) return
    console.error(`Rate limit binding ${binding} is missing.`)
    throw new HttpError(503, 'This service is temporarily unavailable.')
  }
  const { success } = await limiter.limit({ key })
  if (!success) throw new HttpError(429, 'Too many requests. Wait a minute and try again.')
}

// ---------- Input validation ----------

function declaredLength(request) {
  return Number(request.headers.get('Content-Length') || 0)
}

export async function readJson(request, maxBytes = 32 * 1024) {
  if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) throw new HttpError(415, 'Send the request as JSON.')
  if (declaredLength(request) > maxBytes) throw new HttpError(413, 'The request is too large.')
  const raw = await request.text()
  if (encoder.encode(raw).length > maxBytes) throw new HttpError(413, 'The request is too large.')
  let body
  try { body = JSON.parse(raw) } catch { throw new HttpError(400, 'The request is not valid JSON.') }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'The request is not valid.')
  return body
}

export async function readUpload(request, maxBytes) {
  const length = declaredLength(request)
  if (!length) throw new HttpError(411, 'The upload size is required.')
  if (length > maxBytes + 64 * 1024) throw new HttpError(413, 'Files must be smaller than 25 MB.')
  try { return await request.formData() } catch { throw new HttpError(400, 'The upload is not valid.') }
}

export function textField(value, label, { max, required = false, multiline = false } = {}) {
  if (value === undefined || value === null) value = ''
  if (typeof value !== 'string') throw new HttpError(400, `${label} is not valid.`)
  const cleaned = (multiline ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '') : value.replace(/[\u0000-\u001F\u007F]+/g, ' ')).trim()
  if (required && !cleaned) throw new HttpError(400, `${label} is required.`)
  if (cleaned.length > max) throw new HttpError(400, `${label} is too long.`)
  return cleaned
}

const EMAIL_PATTERN = /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/

export function normalizeEmail(value) {
  if (typeof value !== 'string') return ''
  const email = value.trim().toLowerCase()
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : ''
}

export function emailField(value) {
  const email = normalizeEmail(value)
  if (!email) throw new HttpError(400, 'Enter a valid email address.')
  return email
}

export function dateField(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(`${value}T00:00:00Z`)
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value)) return value
  }
  throw new HttpError(400, 'Enter a valid date.')
}

export function timeField(value) {
  if (value === '' || value === null) return ''
  if (typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value)) return value
  throw new HttpError(400, 'Enter a valid time.')
}

export function httpsUrlField(value) {
  const url = textField(value, 'Meeting link', { max: 500 })
  if (!url) return ''
  try {
    if (new URL(url).protocol === 'https:') return url
  } catch { /* handled below */ }
  throw new HttpError(400, 'The meeting link must start with https://')
}

// ---------- Secrets and passwords ----------

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function sha256(value) {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
}

// Compares fixed-length digests so timing does not reveal the secret.
export async function safeEqual(left, right) {
  const [a, b] = await Promise.all([sha256(String(left)), sha256(String(right))])
  let difference = 0
  for (let index = 0; index < a.length; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index)
  return difference === 0
}

export async function verifyPassword(password, storedHash) {
  const [saltHex = '', expected = ''] = String(storedHash || '').split(':')
  const salt = new Uint8Array((saltHex.match(/[0-9a-f]{2}/g) || ['00']).map((byte) => parseInt(byte, 16)))
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' }, key, 256)
  return safeEqual(toHex(bits), expected)
}

export function adminConfigIsStrong(env) {
  return String(env.ADMIN_PASSWORD || '').length >= MIN_ADMIN_PASSWORD_LENGTH && String(env.ADMIN_SESSION_SECRET || '').length >= MIN_SESSION_SECRET_LENGTH
}

// Changes whenever the admin password or secret changes, which revokes old sessions.
export async function adminFingerprint(env) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(env.ADMIN_SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(env.ADMIN_PASSWORD)))
}

// ---------- Server-side sessions ----------

const COOKIE_NAMES = { admin: '__Host-overdrive_admin', client: '__Host-overdrive_client' }

function sessionCookie(kind, value, maxAge) {
  return `${COOKIE_NAMES[kind]}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`
}

function sessionToken(request, kind) {
  const prefix = `${COOKIE_NAMES[kind]}=`
  const match = (request.headers.get('Cookie') || '').split(';').map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(prefix))
  const token = match ? match.slice(prefix.length) : ''
  return /^[0-9a-f]{64}$/.test(token) ? token : ''
}

export async function createSession(env, kind, email, fingerprint) {
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)))
  const now = Math.floor(Date.now() / 1000)
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run()
  // Only a hash is stored, so a database leak does not expose usable sessions.
  await env.DB.prepare('INSERT INTO sessions (token_hash, kind, email, fingerprint, expires_at) VALUES (?, ?, ?, ?, ?)').bind(await sha256(token), kind, email, fingerprint, now + SESSION_SECONDS).run()
  return sessionCookie(kind, token, SESSION_SECONDS)
}

export async function readSession(request, env, kind) {
  const token = sessionToken(request, kind)
  if (!token || !env.DB) return null
  return env.DB.prepare('SELECT email, fingerprint FROM sessions WHERE token_hash = ? AND kind = ? AND expires_at > ?').bind(await sha256(token), kind, Math.floor(Date.now() / 1000)).first()
}

export async function destroySession(request, env, kind) {
  const token = sessionToken(request, kind)
  if (token && env.DB) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ? AND kind = ?').bind(await sha256(token), kind).run()
  return sessionCookie(kind, '', 0)
}

// ---------- Turnstile ----------

export async function requireTurnstile(request, env, token) {
  const failure = new HttpError(400, 'Complete the security check and try again.')
  if (!env.TURNSTILE_SECRET_KEY) {
    if (isLocalRequest(request)) return
    console.error('TURNSTILE_SECRET_KEY is missing.')
    throw failure
  }
  if (typeof token !== 'string' || !token || token.length > 2048) throw failure
  const form = new FormData()
  form.append('secret', env.TURNSTILE_SECRET_KEY)
  form.append('response', token)
  const remoteIp = request.headers.get('CF-Connecting-IP')
  if (remoteIp) form.append('remoteip', remoteIp)
  let result
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form })
    result = await response.json()
  } catch { throw failure }
  if (result.success !== true) throw failure
  if (!isLocalRequest(request) && result.hostname && result.hostname !== new URL(request.url).hostname) throw failure
}

// ---------- Files ----------

export const MAX_FILE_BYTES = 25 * 1024 * 1024

const startsWith = (...signature) => (bytes) => signature.every((byte, index) => bytes[index] === byte)
const isZip = startsWith(0x50, 0x4B, 0x03, 0x04)
const isLegacyOffice = startsWith(0xD0, 0xCF, 0x11, 0xE0)
const isJpeg = startsWith(0xFF, 0xD8, 0xFF)
const isPlainText = (bytes) => !bytes.includes(0)

const FILE_TYPES = {
  pdf: { mime: 'application/pdf', preview: true, matches: startsWith(0x25, 0x50, 0x44, 0x46) },
  png: { mime: 'image/png', preview: true, matches: startsWith(0x89, 0x50, 0x4E, 0x47) },
  jpg: { mime: 'image/jpeg', preview: true, matches: isJpeg },
  jpeg: { mime: 'image/jpeg', preview: true, matches: isJpeg },
  gif: { mime: 'image/gif', preview: true, matches: startsWith(0x47, 0x49, 0x46, 0x38) },
  webp: { mime: 'image/webp', preview: true, matches: (bytes) => startsWith(0x52, 0x49, 0x46, 0x46)(bytes) && startsWith(0x57, 0x45, 0x42, 0x50)(bytes.subarray(8)) },
  txt: { mime: 'text/plain; charset=utf-8', matches: isPlainText },
  csv: { mime: 'text/csv; charset=utf-8', matches: isPlainText },
  doc: { mime: 'application/msword', matches: isLegacyOffice },
  xls: { mime: 'application/vnd.ms-excel', matches: isLegacyOffice },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', matches: isZip },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', matches: isZip },
}

function fileType(name) {
  const extension = name.includes('.') ? name.split('.').pop().toLowerCase() : ''
  return Object.hasOwn(FILE_TYPES, extension) ? FILE_TYPES[extension] : null
}

export function safeFileName(name) {
  const cleaned = String(name).replace(/[^a-zA-Z0-9._-]/g, '-')
  // Keeps the extension when a long name has to be shortened.
  return cleaned.length > 150 ? cleaned.slice(-150) : cleaned
}

// The content type comes from the extension and the file bytes, never from the uploader.
export async function inspectUpload(file) {
  if (!(file instanceof File) || !file.size) throw new HttpError(400, 'Choose a file to upload.')
  if (file.size > MAX_FILE_BYTES) throw new HttpError(413, 'Files must be smaller than 25 MB.')
  const type = fileType(file.name)
  if (!type) throw new HttpError(415, 'This file type is not allowed.')
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer())
  if (!type.matches(head)) throw new HttpError(415, 'The file content does not match its extension.')
  return { mime: type.mime, displayName: textField(file.name.replace(/[\\/]/g, '-').slice(-200), 'File name', { max: 200, required: true }) }
}

export function documentResponse(object, fileName, forceDownload) {
  const type = fileType(fileName)
  const inline = Boolean(type?.preview) && !forceDownload
  const isPdf = type?.mime === 'application/pdf'
  let policy = "default-src 'none'; frame-ancestors 'none'; sandbox"
  // Browser PDF viewers do not run inside a sandbox.
  if (inline && isPdf) policy = "script-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  else if (inline) policy = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox"
  return new Response(object.body, {
    headers: {
      'Content-Type': type?.mime || 'application/octet-stream',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${safeFileName(fileName)}"`,
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': policy,
    },
  })
}
