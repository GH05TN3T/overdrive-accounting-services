import { MESSAGE_COLUMNS, configured } from '../config.js'
import { verifyPassword } from '../lib/crypto.js'
import { HttpError, clientIp, enforceRateLimit, json } from '../lib/http.js'
import { createSession, destroySession } from '../lib/sessions.js'
import { requireTurnstile } from '../lib/turnstile.js'
import { dateField, normalizeEmail, readJson, textField, timeField } from '../lib/validation.js'
import { currentClient, requireClient, requireDatabase } from '../services/auth.js'
import { downloadDocument, uploadDocument } from '../services/documents.js'
import { sendEmailWithResend } from '../services/mail.js'
import { ensureTaxTasks, messageFields, saveMessage } from '../services/records.js'

// Used so a login for an unknown email takes as long as one for a real account.
const DUMMY_PASSWORD_HASH = `${'00'.repeat(16)}:${'00'.repeat(32)}`

export async function handleClientApi(request, env, url) {
  const path = url.pathname
  const method = request.method
  requireDatabase(env)

  // Self-registration would let anyone claim another person's email and read their records.
  if (path === '/api/client/register') throw new HttpError(403, 'Self-registration is disabled until email verification is available.')

  if (path === '/api/client/login' && method === 'POST') {
    await enforceRateLimit(request, env, 'LOGIN_LIMITER', `client:${clientIp(request)}`)
    const body = await readJson(request)
    await requireTurnstile(request, env, body.turnstile_token, 'client_login')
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
      env.DB.prepare(
        'SELECT id, file_name, category, created_at FROM documents WHERE client_email = ? AND is_published = 1 ORDER BY created_at DESC',
      )
        .bind(email)
        .all(),
      env.DB.prepare(`SELECT ${MESSAGE_COLUMNS} FROM email_messages WHERE client_email = ? ORDER BY created_at DESC LIMIT 8`)
        .bind(email)
        .all(),
      env.DB.prepare('SELECT * FROM tax_tasks WHERE client_email = ? ORDER BY due_date ASC, created_at ASC').bind(email).all(),
    ])
    return json({
      client: client || { email },
      appointments: appointments.results || [],
      documents: documents.results || [],
      messages: messages.results || [],
      tax_tasks: tasks.results || [],
    })
  }

  if (path === '/api/client/messages' && method === 'GET') {
    await env.DB.prepare("UPDATE email_messages SET is_read = 1 WHERE client_email = ? AND direction = 'outbound'").bind(email).run()
    const result = await env.DB.prepare(`SELECT ${MESSAGE_COLUMNS} FROM email_messages WHERE client_email = ? ORDER BY created_at ASC`)
      .bind(email)
      .all()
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
    if (body.appointment_date !== undefined) {
      updates.push('appointment_date = ?')
      values.push(dateField(body.appointment_date))
    }
    if (body.appointment_time !== undefined) {
      updates.push('appointment_time = ?')
      values.push(timeField(body.appointment_time))
    }
    if (body.status !== undefined) {
      if (body.status !== 'cancelled') throw new HttpError(400, 'Invalid client appointment status.')
      updates.push('status = ?')
      values.push(body.status)
    }
    if (!updates.length) throw new HttpError(400, 'No appointment changes were provided.')
    const result = await env.DB.prepare(
      `UPDATE appointments SET ${updates.join(', ')}, updated_at = datetime('now') WHERE id = ? AND email = ?`,
    )
      .bind(...values, appointmentMatch[1], email)
      .run()
    if (!result.meta.changes) throw new HttpError(404, 'Appointment not found.')
    return json({ ok: true })
  }

  if (path === '/api/client/tax-tasks' && method === 'PATCH') {
    const body = await readJson(request)
    if (!['requested', 'uploaded'].includes(body.status)) throw new HttpError(400, 'Invalid task status.')
    const result = await env.DB.prepare("UPDATE tax_tasks SET status = ?, updated_at = datetime('now') WHERE id = ? AND client_email = ?")
      .bind(body.status, textField(body.id, 'Task', { max: 400, required: true }), email)
      .run()
    if (!result.meta.changes) throw new HttpError(404, 'Task not found.')
    return json({ ok: true })
  }

  if (path === '/api/client/profile' && method === 'PATCH') {
    const body = await readJson(request)
    const name = textField(body.name, 'Name', { max: 120 })
    const business = textField(body.business, 'Business name', { max: 160 })
    const phone = textField(body.phone, 'Phone', { max: 40 })
    await env.DB.prepare("UPDATE clients SET name = ?, business = ?, phone = ?, updated_at = datetime('now') WHERE email = ?")
      .bind(name, business, phone, email)
      .run()
    await env.DB.prepare('UPDATE client_users SET name = ?, business = ? WHERE email = ?').bind(name, business, email).run()
    return json({ ok: true })
  }

  if (path === '/api/client/documents' && method === 'GET') {
    const result = await env.DB.prepare(
      'SELECT id, file_name, category, created_at FROM documents WHERE client_email = ? AND is_published = 1 ORDER BY created_at DESC',
    )
      .bind(email)
      .all()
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
