import { APPOINTMENT_STATUSES, CATEGORIES, MESSAGE_COLUMNS, adminEmails, configured } from '../config.js'
import { safeEqual } from '../lib/crypto.js'
import { HttpError, clientIp, enforceRateLimit, json } from '../lib/http.js'
import { adminConfigIsStrong, adminFingerprint, createSession, destroySession } from '../lib/sessions.js'
import { requireTurnstile } from '../lib/turnstile.js'
import { dateField, emailField, httpsUrlField, normalizeEmail, readJson, textField, timeField } from '../lib/validation.js'
import { currentAdmin, requireAdmin, requireDatabase, requireStorage } from '../services/auth.js'
import { downloadDocument, uploadDocument } from '../services/documents.js'
import { notifyAppointmentUpdate, sendEmailWithResend } from '../services/mail.js'
import { ensureClient, messageFields, saveMessage } from '../services/records.js'

export async function handleAdminApi(request, env, url) {
  const path = url.pathname
  const method = request.method

  if (path === '/api/admin/session' && method === 'GET') {
    const admin = env.DB ? await currentAdmin(request, env) : null
    return json({ authenticated: Boolean(admin), email: admin || '', isAdmin: Boolean(admin), configured: configured(env) })
  }

  if (path === '/api/admin/login' && method === 'POST') {
    requireDatabase(env)
    await enforceRateLimit(request, env, 'LOGIN_LIMITER', `admin:${clientIp(request)}`)
    if (!adminConfigIsStrong(env))
      throw new HttpError(503, 'Admin sign-in needs an ADMIN_PASSWORD of 12+ characters and an ADMIN_SESSION_SECRET of 32+ characters.')
    const body = await readJson(request)
    await requireTurnstile(request, env, body.turnstile_token, 'admin_login')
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
    const result = await env.DB.prepare(
      "SELECT c.*, (SELECT COUNT(*) FROM email_messages m WHERE m.client_email = c.email AND m.direction = 'inbound' AND m.is_read = 0) AS unread_count, (SELECT MAX(created_at) FROM email_messages m WHERE m.client_email = c.email) AS last_message_at FROM clients c ORDER BY COALESCE(last_message_at, c.updated_at) DESC",
    ).all()
    return json({ clients: result.results || [] })
  }

  if (path === '/api/admin/messages' && method === 'GET') {
    const email = emailField(url.searchParams.get('client_email'))
    await env.DB.prepare("UPDATE email_messages SET is_read = 1 WHERE client_email = ? AND direction = 'inbound'").bind(email).run()
    const result = await env.DB.prepare(`SELECT ${MESSAGE_COLUMNS} FROM email_messages WHERE client_email = ? ORDER BY created_at ASC`)
      .bind(email)
      .all()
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
    return json(
      { message: { id, client_email: email, direction: 'outbound', subject, body_text: text, created_at: new Date().toISOString() } },
      201,
    )
  }

  const appointmentMatch = path.match(/^\/api\/admin\/appointments\/([^/]+)$/)
  if (appointmentMatch && method === 'PATCH') {
    const body = await readJson(request)
    const validators = {
      status: (value) => {
        if (!APPOINTMENT_STATUSES.includes(value)) throw new HttpError(400, 'Invalid appointment status.')
        return value
      },
      appointment_date: dateField,
      appointment_time: timeField,
      meeting_url: httpsUrlField,
      meeting_notes: (value) => textField(value, 'Meeting notes', { max: 2000, multiline: true }),
      cancellation_reason: (value) => textField(value, 'Cancellation reason', { max: 1000, multiline: true }),
    }
    const fields = Object.keys(validators).filter((field) => body[field] !== undefined)
    if (!fields.length) throw new HttpError(400, 'No appointment changes were provided.')
    const values = fields.map((field) => validators[field](body[field]))
    const result = await env.DB.prepare(
      `UPDATE appointments SET ${fields.map((field) => `${field} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`,
    )
      .bind(...values, appointmentMatch[1])
      .run()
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
    const result = await env.DB.prepare(
      'SELECT id, client_email, file_name, category, is_published, published_at, created_at FROM documents ORDER BY created_at DESC',
    ).all()
    return json({ documents: result.results || [] })
  }

  if (path === '/api/admin/documents' && method === 'POST') return uploadDocument(request, env, '', true)

  const documentMatch = path.match(/^\/api\/admin\/documents\/([^/]+?)(\/download)?$/)
  if (documentMatch && method === 'GET') return downloadDocument(env, url, documentMatch[1], '')

  if (documentMatch && !documentMatch[2] && method === 'PATCH') {
    const body = await readJson(request)
    const category = CATEGORIES.includes(body.category) ? body.category : 'Other'
    const isPublished = body.is_published === true
    await env.DB.prepare('UPDATE documents SET category = ?, is_published = ?, published_at = ? WHERE id = ?')
      .bind(category, isPublished ? 1 : 0, isPublished ? new Date().toISOString() : '', documentMatch[1])
      .run()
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
