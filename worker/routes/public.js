import { SERVICES } from '../config.js'
import { HttpError, clientIp, enforceRateLimit, json } from '../lib/http.js'
import { requireTurnstile } from '../lib/turnstile.js'
import { dateField, emailField, readJson, textField } from '../lib/validation.js'
import { requireDatabase } from '../services/auth.js'
import { ensureClient } from '../services/records.js'

export async function createAppointment(request, env) {
  requireDatabase(env)
  await enforceRateLimit(request, env, 'FORM_LIMITER', `appointment:${clientIp(request)}`)
  const body = await readJson(request)
  await requireTurnstile(request, env, body.turnstile_token, 'appointment')
  const name = textField(body.name, 'Name', { max: 120, required: true })
  const email = emailField(body.email)
  const business = textField(body.business, 'Business name', { max: 160 })
  const notes = textField(body.notes, 'Notes', { max: 2000, multiline: true })
  if (!SERVICES.includes(body.service)) throw new HttpError(400, 'Choose a service from the list.')
  const date = dateField(body.appointment_date)
  const daysAhead = (Date.parse(`${date}T00:00:00Z`) - Date.now()) / 86400000
  if (daysAhead < -2 || daysAhead > 730) throw new HttpError(400, 'Choose an upcoming date.')
  const id = crypto.randomUUID()
  await env.DB.prepare(
    'INSERT INTO appointments (id, name, email, business, service, appointment_date, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(id, name, email, business, body.service, date, notes, 'new')
    .run()
  await ensureClient(env, email, name, business)
  return json({ id, status: 'new' }, 201)
}
