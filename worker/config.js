export const CATEGORIES = ['Tax document', 'Payroll', 'Accounting', 'Other']

export const SERVICES = [
  'Accounting & bookkeeping',
  'Tax preparation & filing',
  'Payroll management',
  'Fractional CFO',
  'Business advisory',
]

export const APPOINTMENT_STATUSES = ['new', 'confirmed', 'completed', 'cancelled']

export const MAX_EMAIL_BYTES = 10 * 1024 * 1024

export const MESSAGE_COLUMNS = 'id, client_email, direction, subject, body_text, is_read, created_at'

export function adminEmails(env) {
  return String(env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
}

// The public site sends clients to SecureFilePro, so the built-in portal API stays off unless enabled on purpose.
export function clientPortalEnabled(env) {
  return env.CLIENT_PORTAL_ENABLED === 'true'
}

export function configured(env) {
  return { database: Boolean(env.DB), documents: Boolean(env.DOCUMENTS), clientAccounts: clientPortalEnabled(env) }
}
