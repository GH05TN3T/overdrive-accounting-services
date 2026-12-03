import { encoder } from './crypto.js'
import { HttpError } from './http.js'

function declaredLength(request) {
  return Number(request.headers.get('Content-Length') || 0)
}

export async function readJson(request, maxBytes = 32 * 1024) {
  if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json'))
    throw new HttpError(415, 'Send the request as JSON.')
  if (declaredLength(request) > maxBytes) throw new HttpError(413, 'The request is too large.')
  const raw = await request.text()
  if (encoder.encode(raw).length > maxBytes) throw new HttpError(413, 'The request is too large.')
  let body
  try {
    body = JSON.parse(raw)
  } catch {
    throw new HttpError(400, 'The request is not valid JSON.')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'The request is not valid.')
  return body
}

export async function readUpload(request, maxBytes) {
  const length = declaredLength(request)
  if (!length) throw new HttpError(411, 'The upload size is required.')
  if (length > maxBytes + 64 * 1024) throw new HttpError(413, 'Files must be smaller than 25 MB.')
  try {
    return await request.formData()
  } catch {
    throw new HttpError(400, 'The upload is not valid.')
  }
}

export function textField(value, label, { max, required = false, multiline = false } = {}) {
  if (value === undefined || value === null) value = ''
  if (typeof value !== 'string') throw new HttpError(400, `${label} is not valid.`)
  const cleaned = (
    multiline
      ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
      : value.replace(/[\u0000-\u001F\u007F]+/g, ' ')
  ).trim()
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
  } catch {
    /* handled below */
  }
  throw new HttpError(400, 'The meeting link must start with https://')
}
