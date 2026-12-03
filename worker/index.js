import PostalMime from 'postal-mime'
import {
  HttpError, MAX_FILE_BYTES, adminConfigIsStrong, adminFingerprint, clientIp, createSession, dateField, destroySession,
  documentResponse, emailField, enforceRateLimit, httpsUrlField, inspectUpload, isLocalRequest, isSameOrigin, json,
  normalizeEmail, readJson, readSession, readUpload, requireTurnstile, safeEqual, safeFileName, textField, timeField,
  verifyPassword, withSecurityHeaders,
} from './security.js'

const CATEGORIES = ['Tax document', 'Payroll', 'Accounting', 'Other']
const SERVICES = ['Accounting & bookkeeping', 'Tax preparation & filing', 'Payroll management', 'Fractional CFO', 'Business advisory']
const APPOINTMENT_STATUSES = ['new', 'confirmed', 'completed', 'cancelled']
const MAX_EMAIL_BYTES = 10 * 1024 * 1024
const MESSAGE_COLUMNS = 'id, client_email, direction, subject, body_text, is_read, created_at'
// Used so a login for an unknown email takes as long as one for a real account.
const DUMMY_PASSWORD_HASH = `${'00'.repeat(16)}:${'00'.repeat(32)}`

function adminEmails(env) {
  return (env.ADMIN_EMAILS || env.ADMIN_EMAIL || '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean)
}

// The public site sends clients to SecureFilePro, so the built-in portal API stays off unless enabled on purpose.
function clientPortalEnabled(env) {
  return env.CLIENT_PORTAL_ENABLED === 'true'
}

function configured(env) {
  return { database: Boolean(env.DB), documents: Boolean(env.DOCUMENTS), clientAccounts: clientPortalEnabled(env) }
}

async function currentAdmin(request, env) {
  if (!adminConfigIsStrong(env)) return null
  const session = await readSession(request, env, 'admin')
  if (!session || !adminEmails(env).includes(session.email)) return null
  return await safeEqual(session.fingerprint, await adminFingerprint(env)) ? session.email : null
}

async function currentClient(request, env) {
  const session = await readSession(request, env, 'client')
  if (!session) return null
  const user = await env.DB.prepare('SELECT password_hash FROM client_users WHERE email = ?').bind(session.email).first()
  return user && await safeEqual(session.fingerprint, user.password_hash) ? session.email : null
}

function requireDatabase(env) {
  if (!env.DB) throw new HttpError(503, 'Cloudflare D1 is not connected yet.')
}

function requireStorage(env) {
  if (!env.DB || !env.DOCUMENTS) throw new HttpError(503, 'Cloudflare D1 and R2 are not connected yet.')
}

async function requireAdmin(request, env) {
  requireDatabase(env)
  const email = await currentAdmin(request, env)
  if (!email) throw new HttpError(401, 'Admin authentication required.')
  return email
}

async function requireClient(request, env) {
  requireDatabase(env)
  const email = await currentClient(request, env)
  if (!email) throw new HttpError(401, 'Client authentication required.')
  return email
}

// New details only fill blank fields: unauthenticated input never overwrites an existing client record.
async function ensureClient(env, email, name = '', business = '') {
  await env.DB.prepare("INSERT INTO clients (email, name, business) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET name = CASE WHEN clients.name = '' THEN excluded.name ELSE clients.name END, business = CASE WHEN COALESCE(clients.business, '') = '' THEN excluded.business ELSE clients.business END, updated_at = datetime('now')").bind(email, name, business).run()
}

async function ensureTaxTasks(env, email) {
  const year = String(new Date().getFullYear())
  const tasks = [
    ['Prior-year tax return', 'Upload your most recent filed tax return.'],
    ['Income records', 'Upload business income statements, 1099s, and other revenue records.'],
    ['Expense records', 'Upload receipts, expense summaries, and deductible business costs.'],
    ['Payroll records', 'Upload payroll summaries, W-2s, 1099s, and year-end reports when available.'],
  ]
  for (const [title, description] of tasks) {
    await env.DB.prepare('INSERT OR IGNORE INTO tax_tasks (id, client_email, tax_year, title, description, status) VALUES (?, ?, ?, ?, ?, ?)').bind(`${email}-${year}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, email, year, title, description, 'requested').run()
  }
}

async function saveMessage(env, { email, direction, subject, text, providerId = '', messageId = '', isRead }) {
  const id = crypto.randomUUID()
  await env.DB.prepare('INSERT INTO email_messages (id, client_email, direction, subject, body_text, provider_id, message_id, is_read) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, email, direction, subject, text, providerId, messageId, isRead ? 1 : 0).run()
  return id
}

async function sendEmailWithResend(env, email, subject, text, replyTo = '') {
  if (!env.RESEND_API_KEY) return { error: 'RESEND_API_KEY is not configured in Cloudflare.' }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.EMAIL_FROM || 'Info@OverdriveAccountingServices.com', to: [email], subject, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
    })
    const data = await response.json()
    if (!response.ok) {
      console.error('Resend rejected a message:', response.status, data.message)
      return { error: 'Resend could not send the email.' }
    }
    return { id: data.id || '' }
  } catch (error) {
    console.error('Resend request failed:', error.message)
    return { error: 'Resend could not send the email.' }
  }
}

async function notifyAppointmentUpdate(env, appointment) {
  const statusLabel = appointment.status === 'cancelled' ? 'cancelled' : appointment.status === 'completed' ? 'completed' : 'scheduled'
  const subject = appointment.status === 'cancelled' ? 'Update to your Overdrive consultation' : 'Your Overdrive consultation details'
  const lines = [
    `Hello ${appointment.name || 'there'},`,
    '',
    `Your Overdrive Accounting Services consultation is ${statusLabel}.`,
    `Date: ${appointment.appointment_date || 'To be confirmed'}`,
    `Time: ${appointment.appointment_time || 'To be confirmed'}`,
  ]
  if (appointment.meeting_url) lines.push(`Meeting link: ${appointment.meeting_url}`)
  if (appointment.meeting_notes) lines.push('', `Notes: ${appointment.meeting_notes}`)
  if (appointment.cancellation_reason) lines.push('', `Cancellation reason: ${appointment.cancellation_reason}`)
  lines.push('', 'Overdrive Accounting Services', 'Info@OverdriveAccountingServices.com', '(352) 749-2459')
  const sent = await sendEmailWithResend(env, appointment.email, subject, lines.join('\n'))
  if (sent.error) return { sent: false, error: sent.error }
  try {
    await saveMessage(env, { email: appointment.email, direction: 'outbound', subject, text: lines.join('\n'), providerId: sent.id, isRead: true })
  } catch { /* Messaging migration may not be installed yet. */ }
  return { sent: true }
}

async function handleInboundEmail(message, env) {
  if (!env.DB) throw new Error('D1 binding DB is not configured.')
  const email = normalizeEmail(message.from)
  if (!email) return message.setReject('Invalid sender address.')
  if (message.rawSize > MAX_EMAIL_BYTES) return message.setReject('Message is too large.')
  if (env.FORM_LIMITER && !(await env.FORM_LIMITER.limit({ key: `mail:${email}` })).success) return message.setReject('Too many messages. Try again later.')
  const parsed = await new PostalMime().parse(await new Response(message.raw).arrayBuffer())
  // Header values are attacker controlled: clean and shorten them instead of trusting them. HTML bodies are not stored.
  const clean = (value, max) => String(value || '').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim().slice(0, max)
  await ensureClient(env, email, clean(parsed.from?.name, 120))
  await saveMessage(env, { email, direction: 'inbound', subject: clean(parsed.subject, 200) || '(no subject)', text: clean(parsed.text, 20000), messageId: clean(message.headers.get('message-id'), 300), isRead: false })
}

function messageFields(body) {
  return {
    subject: textField(body.subject, 'Subject', { max: 160, required: true }),
    text: textField(body.body_text, 'Message', { max: 10000, required: true, multiline: true }),
  }
}

async function uploadDocument(request, env, uploader, isAdmin) {
  requireStorage(env)
  const form = await readUpload(request, MAX_FILE_BYTES)
  const file = form.get('file')
  const { mime, displayName } = await inspectUpload(file)
  const clientEmail = isAdmin ? emailField(form.get('client_email')) : uploader
  const category = CATEGORIES.includes(form.get('category')) ? form.get('category') : 'Other'
  const isPublished = isAdmin ? form.get('is_published') === 'true' : true
  const publishedAt = isPublished ? new Date().toISOString() : ''
  const storagePath = `${clientEmail}/${crypto.randomUUID()}-${safeFileName(displayName)}`
  await env.DOCUMENTS.put(storagePath, file.stream(), { httpMetadata: { contentType: mime } })
  const id = crypto.randomUUID()
  try {
    await env.DB.prepare('INSERT INTO documents (id, client_email, file_name, storage_path, category, is_published, published_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, clientEmail, displayName, storagePath, category, isPublished ? 1 : 0, publishedAt).run()
  } catch (error) {
    await env.DOCUMENTS.delete(storagePath)
    throw error
  }
  return json({ document: { id, client_email: clientEmail, file_name: displayName, category, is_published: isPublished ? 1 : 0, published_at: publishedAt, created_at: new Date().toISOString() } }, 201)
}

async function downloadDocument(env, url, id, ownerEmail) {
  requireStorage(env)
  const document = await env.DB.prepare('SELECT * FROM documents WHERE id = ?').bind(id).first()
  if (!document || (ownerEmail && (document.client_email !== ownerEmail || !document.is_published))) throw new HttpError(404, 'Document not found.')
  const object = await env.DOCUMENTS.get(document.storage_path)
  if (!object) throw new HttpError(404, 'Stored file not found.')
  return documentResponse(object, document.file_name, url.searchParams.get('download') === '1')
}

async function handleAdminApi(request, env, url) {
  const path = url.pathname
  const method = request.method

  if (path === '/api/admin/session' && method === 'GET') {
    const admin = env.DB ? await currentAdmin(request, env) : null
    return json({ authenticated: Boolean(admin), email: admin || '', isAdmin: Boolean(admin), configured: configured(env) })
  }

  if (path === '/api/admin/login' && method === 'POST') {
    requireDatabase(env)
    await enforceRateLimit(request, env, 'LOGIN_LIMITER', `admin:${clientIp(request)}`)
    if (!adminConfigIsStrong(env)) throw new HttpError(503, 'Admin sign-in needs an ADMIN_PASSWORD of 12+ characters and an ADMIN_SESSION_SECRET of 32+ characters.')
    const body = await readJson(request)
    await requireTurnstile(request, env, body.turnstile_token)
    const email = normalizeEmail(body.email)
    const passwordMatches = await safeEqual(typeof body.password === 'string' ? body.password : '', env.ADMIN_PASSWORD)
    if (!adminEmails(env).includes(email) || !passwordMatches) {
      console.warn('Failed admin login from', clientIp(request))
      throw new HttpError(401, 'Invalid admin email or password.')
    }
    const cookie = await createSession(env, 'admin', email, await adminFingerprint(env))
    console.log('Admin login from', clientIp(request))
    return json({ authenticated: true, email, isAdmin: true }, 200, { 'Set-Cookie': cookie })
  }

  if (path === '/api/admin/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'Set-Cookie': await destroySession(request, env, 'admin') })
  }

  // Every route below this line requires an authenticated admin.
  await requireAdmin(request, env)

  if (path === '/api/admin/appointments' && method === 'GET') {
    const result = await env.DB.prepare('SELECT * FROM appointments ORDER BY appointment_date ASC, created_at DESC').all()
    return json({ appointments: result.results || [] })
  }

  if (path === '/api/admin/clients' && method === 'GET') {
    const result = await env.DB.prepare("SELECT c.*, (SELECT COUNT(*) FROM email_messages m WHERE m.client_email = c.email AND m.direction = 'inbound' AND m.is_read = 0) AS unread_count, (SELECT MAX(created_at) FROM email_messages m WHERE m.client_email = c.email) AS last_message_at FROM clients c ORDER BY COALESCE(last_message_at, c.updated_at) DESC").all()
    return json({ clients: result.results || [] })
  }

  if (path === '/api/admin/messages' && method === 'GET') {
    const email = emailField(url.searchParams.get('client_email'))
    await env.DB.prepare("UPDATE email_messages SET is_read = 1 WHERE client_email = ? AND direction = 'inbound'").bind(email).run()
    const result = await env.DB.prepare(`SELECT ${MESSAGE_COLUMNS} FROM email_messages WHERE client_email = ? ORDER BY created_at ASC`).bind(email).all()
    return json({ messages: result.results || [] })
  }

  if (path === '/api/admin/messages' && method === 'POST') {
    const body = await readJson(request)
    const email = emailField(body.client_email)
    const { subject, text } = messageFields(body)
    const sent = await sendEmailWithResend(env, email, subject, text)
    if (sent.error) return json({ error: sent.error }, 503)
    await ensureClient(env, email)
    const id = await saveMessage(env, { email, direction: 'outbound', subject, text, providerId: sent.id, isRead: true })
    return json({ message: { id, client_email: email, direction: 'outbound', subject, body_text: text, created_at: new Date().toISOString() } }, 201)
  }

  const appointmentMatch = path.match(/^\/api\/admin\/appointments\/([^/]+)$/)
  if (appointmentMatch && method === 'PATCH') {
    const body = await readJson(request)
    const validators = {
      status: (value) => { if (!APPOINTMENT_STATUSES.includes(value)) throw new HttpError(400, 'Invalid appointment status.'); return value },
      appointment_date: dateField,
      appointment_time: timeField,
      meeting_url: httpsUrlField,
      meeting_notes: (value) => textField(value, 'Meeting notes', { max: 2000, multiline: true }),
      cancellation_reason: (value) => textField(value, 'Cancellation reason', { max: 1000, multiline: true }),
    }
    const fields = Object.keys(validators).filter((field) => body[field] !== undefined)
    if (!fields.length) throw new HttpError(400, 'No appointment changes were provided.')
    const values = fields.map((field) => validators[field](body[field]))
    const result = await env.DB.prepare(`UPDATE appointments SET ${fields.map((field) => `${field} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).bind(...values, appointmentMatch[1]).run()
    if (!result.meta.changes) throw new HttpError(404, 'Appointment not found.')
    const appointment = await env.DB.prepare('SELECT * FROM appointments WHERE id = ?').bind(appointmentMatch[1]).first()
    const emailResult = body.notify_client === false ? { sent: true } : await notifyAppointmentUpdate(env, appointment)
    return json({ ok: true, email_sent: emailResult.sent, email_error: emailResult.error || '' })
  }

  if (appointmentMatch && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM appointments WHERE id = ?').bind(appointmentMatch[1]).run()
    return json({ ok: true })
  }

  if (path === '/api/admin/documents' && method === 'GET') {
    const result = await env.DB.prepare('SELECT id, client_email, file_name, category, is_published, published_at, created_at FROM documents ORDER BY created_at DESC').all()
    return json({ documents: result.results || [] })
  }

  if (path === '/api/admin/documents' && method === 'POST') return uploadDocument(request, env, '', true)

  const documentMatch = path.match(/^\/api\/admin\/documents\/([^/]+?)(\/download)?$/)
  if (documentMatch && method === 'GET') return downloadDocument(env, url, documentMatch[1], '')

  if (documentMatch && !documentMatch[2] && method === 'PATCH') {
    const body = await readJson(request)
    const category = CATEGORIES.includes(body.category) ? body.category : 'Other'
    const isPublished = body.is_published === true
    await env.DB.prepare('UPDATE documents SET category = ?, is_published = ?, published_at = ? WHERE id = ?').bind(category, isPublished ? 1 : 0, isPublished ? new Date().toISOString() : '', documentMatch[1]).run()
    return json({ ok: true })
  }

  if (documentMatch && !documentMatch[2] && method === 'DELETE') {
    requireStorage(env)
    const document = await env.DB.prepare('SELECT storage_path FROM documents WHERE id = ?').bind(documentMatch[1]).first()
    if (document) await env.DOCUMENTS.delete(document.storage_path)
    await env.DB.prepare('DELETE FROM documents WHERE id = ?').bind(documentMatch[1]).run()
    return json({ ok: true })
  }

  throw new HttpError(404, 'API route not found.')
}

async function handleClientApi(request, env, url) {
  const path = url.pathname
  const method = request.method
  requireDatabase(env)

  // Self-registration would let anyone claim another person's email and read their records.
  if (path === '/api/client/register') throw new HttpError(403, 'Self-registration is disabled until email verification is available.')

  if (path === '/api/client/login' && method === 'POST') {
    await enforceRateLimit(request, env, 'LOGIN_LIMITER', `client:${clientIp(request)}`)
    const body = await readJson(request)
    await requireTurnstile(request, env, body.turnstile_token)
    const email = normalizeEmail(body.email)
    const password = typeof body.password === 'string' ? body.password.slice(0, 200) : ''
    const user = email ? await env.DB.prepare('SELECT email, password_hash FROM client_users WHERE email = ?').bind(email).first() : null
    const passwordMatches = await verifyPassword(password, user?.password_hash || DUMMY_PASSWORD_HASH)
    if (!user || !passwordMatches) throw new HttpError(401, 'Invalid email or password.')
    await env.DB.prepare("UPDATE client_users SET last_login = datetime('now') WHERE email = ?").bind(email).run()
    return json({ authenticated: true, email }, 200, { 'Set-Cookie': await createSession(env, 'client', email, user.password_hash) })
  }

  if (path === '/api/client/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'Set-Cookie': await destroySession(request, env, 'client') })
  }

  if (path === '/api/client/session' && method === 'GET') {
    const email = await currentClient(request, env)
    return json({ authenticated: Boolean(email), email, configured: configured(env) })
  }

  // Every route below this line requires an authenticated client.
  const email = await requireClient(request, env)

  if (path === '/api/client/overview' && method === 'GET') {
    await ensureTaxTasks(env, email)
    const [client, appointments, documents, messages, tasks] = await Promise.all([
      env.DB.prepare('SELECT email, name, business, phone, created_at FROM clients WHERE email = ?').bind(email).first(),
      env.DB.prepare('SELECT * FROM appointments WHERE email = ? ORDER BY appointment_date ASC, created_at DESC').bind(email).all(),
      env.DB.prepare('SELECT id, file_name, category, created_at FROM documents WHERE client_email = ? AND is_published = 1 ORDER BY created_at DESC').bind(email).all(),
      env.DB.prepare(`SELECT ${MESSAGE_COLUMNS} FROM email_messages WHERE client_email = ? ORDER BY created_at DESC LIMIT 8`).bind(email).all(),
      env.DB.prepare('SELECT * FROM tax_tasks WHERE client_email = ? ORDER BY due_date ASC, created_at ASC').bind(email).all(),
    ])
    return json({ client: client || { email }, appointments: appointments.results || [], documents: documents.results || [], messages: messages.results || [], tax_tasks: tasks.results || [] })
  }

  if (path === '/api/client/messages' && method === 'GET') {
    await env.DB.prepare("UPDATE email_messages SET is_read = 1 WHERE client_email = ? AND direction = 'outbound'").bind(email).run()
    const result = await env.DB.prepare(`SELECT ${MESSAGE_COLUMNS} FROM email_messages WHERE client_email = ? ORDER BY created_at ASC`).bind(email).all()
    return json({ messages: result.results || [] })
  }

  if (path === '/api/client/messages' && method === 'POST') {
    await enforceRateLimit(request, env, 'FORM_LIMITER', `message:${email}`)
    const { subject, text } = messageFields(await readJson(request))
    const sent = await sendEmailWithResend(env, env.EMAIL_FROM || 'Info@OverdriveAccountingServices.com', subject, text, email)
    if (sent.error) return json({ error: sent.error }, 503)
    await saveMessage(env, { email, direction: 'inbound', subject, text, providerId: sent.id, isRead: false })
    return json({ ok: true }, 201)
  }

  const appointmentMatch = path.match(/^\/api\/client\/appointments\/([^/]+)$/)
  if (appointmentMatch && method === 'PATCH') {
    const body = await readJson(request)
    const updates = []
    const values = []
    if (body.appointment_date !== undefined) { updates.push('appointment_date = ?'); values.push(dateField(body.appointment_date)) }
    if (body.appointment_time !== undefined) { updates.push('appointment_time = ?'); values.push(timeField(body.appointment_time)) }
    if (body.status !== undefined) {
      if (body.status !== 'cancelled') throw new HttpError(400, 'Invalid client appointment status.')
      updates.push('status = ?'); values.push(body.status)
    }
    if (!updates.length) throw new HttpError(400, 'No appointment changes were provided.')
    const result = await env.DB.prepare(`UPDATE appointments SET ${updates.join(', ')}, updated_at = datetime('now') WHERE id = ? AND email = ?`).bind(...values, appointmentMatch[1], email).run()
    if (!result.meta.changes) throw new HttpError(404, 'Appointment not found.')
    return json({ ok: true })
  }

  if (path === '/api/client/tax-tasks' && method === 'PATCH') {
    const body = await readJson(request)
    if (!['requested', 'uploaded'].includes(body.status)) throw new HttpError(400, 'Invalid task status.')
    const result = await env.DB.prepare("UPDATE tax_tasks SET status = ?, updated_at = datetime('now') WHERE id = ? AND client_email = ?").bind(body.status, textField(body.id, 'Task', { max: 400, required: true }), email).run()
    if (!result.meta.changes) throw new HttpError(404, 'Task not found.')
    return json({ ok: true })
  }

  if (path === '/api/client/profile' && method === 'PATCH') {
    const body = await readJson(request)
    const name = textField(body.name, 'Name', { max: 120 })
    const business = textField(body.business, 'Business name', { max: 160 })
    const phone = textField(body.phone, 'Phone', { max: 40 })
    await env.DB.prepare("UPDATE clients SET name = ?, business = ?, phone = ?, updated_at = datetime('now') WHERE email = ?").bind(name, business, phone, email).run()
    await env.DB.prepare('UPDATE client_users SET name = ?, business = ? WHERE email = ?').bind(name, business, email).run()
    return json({ ok: true })
  }

  if (path === '/api/client/documents' && method === 'GET') {
    const result = await env.DB.prepare('SELECT id, file_name, category, created_at FROM documents WHERE client_email = ? AND is_published = 1 ORDER BY created_at DESC').bind(email).all()
    return json({ documents: result.results || [] })
  }

  if (path === '/api/client/documents' && method === 'POST') {
    await enforceRateLimit(request, env, 'FORM_LIMITER', `upload:${email}`)
    return uploadDocument(request, env, email, false)
  }

  const documentMatch = path.match(/^\/api\/client\/documents\/([^/]+?)(?:\/download)?$/)
  if (documentMatch && method === 'GET') return downloadDocument(env, url, documentMatch[1], email)

  throw new HttpError(404, 'API route not found.')
}

async function createAppointment(request, env) {
  requireDatabase(env)
  await enforceRateLimit(request, env, 'FORM_LIMITER', `appointment:${clientIp(request)}`)
  const body = await readJson(request)
  await requireTurnstile(request, env, body.turnstile_token)
  const name = textField(body.name, 'Name', { max: 120, required: true })
  const email = emailField(body.email)
  const business = textField(body.business, 'Business name', { max: 160 })
  const notes = textField(body.notes, 'Notes', { max: 2000, multiline: true })
  if (!SERVICES.includes(body.service)) throw new HttpError(400, 'Choose a service from the list.')
  const date = dateField(body.appointment_date)
  const daysAhead = (Date.parse(`${date}T00:00:00Z`) - Date.now()) / 86400000
  if (daysAhead < -2 || daysAhead > 730) throw new HttpError(400, 'Choose an upcoming date.')
  const id = crypto.randomUUID()
  await env.DB.prepare('INSERT INTO appointments (id, name, email, business, service, appointment_date, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, name, email, business, body.service, date, notes, 'new').run()
  await ensureClient(env, email, name, business)
  return json({ id, status: 'new' }, 201)
}

async function handleApi(request, env, url) {
  await enforceRateLimit(request, env, 'API_LIMITER', `api:${clientIp(request)}`)
  if (url.pathname.startsWith('/api/admin/')) return handleAdminApi(request, env, url)
  if (url.pathname.startsWith('/api/client/') && clientPortalEnabled(env)) return handleClientApi(request, env, url)
  if (url.pathname === '/api/appointments' && request.method === 'POST') return createAppointment(request, env)
  throw new HttpError(404, 'API route not found.')
}

async function route(request, env) {
  const url = new URL(request.url)
  if (url.protocol === 'http:' && !isLocalRequest(request)) {
    url.protocol = 'https:'
    return Response.redirect(url.toString(), 301)
  }
  const readOnly = request.method === 'GET' || request.method === 'HEAD'
  if (!readOnly && !['POST', 'PATCH', 'DELETE'].includes(request.method)) throw new HttpError(405, 'Method not allowed.')
  if (!readOnly && !isSameOrigin(request)) throw new HttpError(403, 'Cross-origin request blocked.')
  if (url.pathname.startsWith('/api/')) return handleApi(request, env, url)
  if (!readOnly) throw new HttpError(405, 'Method not allowed.')
  return env.ASSETS.fetch(request)
}

export default {
  async fetch(request, env) {
    try {
      return withSecurityHeaders(request, await route(request, env))
    } catch (error) {
      if (error instanceof HttpError) return withSecurityHeaders(request, json({ error: error.message }, error.status))
      // Internal details stay in the logs and are never sent to the visitor.
      console.error('Unhandled error:', error.stack || error.message)
      return withSecurityHeaders(request, json({ error: 'Unexpected server error.' }, 500))
    }
  },

  async email(message, env) {
    await handleInboundEmail(message, env)
  },
}
