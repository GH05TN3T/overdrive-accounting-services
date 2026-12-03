import { textField } from '../lib/validation.js'

// New details only fill blank fields: unauthenticated input never overwrites an existing client record.
export async function ensureClient(env, email, name = '', business = '') {
  await env.DB.prepare(
    "INSERT INTO clients (email, name, business) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET name = CASE WHEN clients.name = '' THEN excluded.name ELSE clients.name END, business = CASE WHEN COALESCE(clients.business, '') = '' THEN excluded.business ELSE clients.business END, updated_at = datetime('now')",
  )
    .bind(email, name, business)
    .run()
}

export async function ensureTaxTasks(env, email) {
  const year = String(new Date().getFullYear())
  const tasks = [
    ['Prior-year tax return', 'Upload your most recent filed tax return.'],
    ['Income records', 'Upload business income statements, 1099s, and other revenue records.'],
    ['Expense records', 'Upload receipts, expense summaries, and deductible business costs.'],
    ['Payroll records', 'Upload payroll summaries, W-2s, 1099s, and year-end reports when available.'],
  ]
  for (const [title, description] of tasks) {
    await env.DB.prepare(
      'INSERT OR IGNORE INTO tax_tasks (id, client_email, tax_year, title, description, status) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(`${email}-${year}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, email, year, title, description, 'requested')
      .run()
  }
}

export async function saveMessage(env, { email, direction, subject, text, providerId = '', messageId = '', isRead }) {
  const id = crypto.randomUUID()
  await env.DB.prepare(
    'INSERT INTO email_messages (id, client_email, direction, subject, body_text, provider_id, message_id, is_read) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(id, email, direction, subject, text, providerId, messageId, isRead ? 1 : 0)
    .run()
  return id
}

export function messageFields(body) {
  return {
    subject: textField(body.subject, 'Subject', { max: 160, required: true }),
    text: textField(body.body_text, 'Message', { max: 10000, required: true, multiline: true }),
  }
}
