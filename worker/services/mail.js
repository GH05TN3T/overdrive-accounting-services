import PostalMime from 'postal-mime'
import { MAX_EMAIL_BYTES } from '../config.js'
import { normalizeEmail } from '../lib/validation.js'
import { ensureClient, saveMessage } from './records.js'

function senderAddress(env) {
  const address = env.EMAIL_FROM || 'Info@OverdriveAccountingServices.com'
  const name = String(env.EMAIL_FROM_NAME || '')
    .replace(/[<>"\r\n]/g, '')
    .trim()
  return name ? `${name} <${address}>` : address
}

export async function sendEmailWithResend(env, email, subject, text, replyTo = '') {
  if (!env.RESEND_API_KEY) return { error: 'RESEND_API_KEY is not configured in Cloudflare.' }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: senderAddress(env), to: [email], subject, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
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

export async function notifyAppointmentUpdate(env, appointment) {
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
    await saveMessage(env, {
      email: appointment.email,
      direction: 'outbound',
      subject,
      text: lines.join('\n'),
      providerId: sent.id,
      isRead: true,
    })
  } catch {
    /* Messaging migration may not be installed yet. */
  }
  return { sent: true }
}

export async function handleInboundEmail(message, env) {
  if (!env.DB) throw new Error('D1 binding DB is not configured.')
  const email = normalizeEmail(message.from)
  if (!email) return message.setReject('Invalid sender address.')
  if (message.rawSize > MAX_EMAIL_BYTES) return message.setReject('Message is too large.')
  if (env.FORM_LIMITER && !(await env.FORM_LIMITER.limit({ key: `mail:${email}` })).success)
    return message.setReject('Too many messages. Try again later.')
  const parsed = await new PostalMime().parse(await new Response(message.raw).arrayBuffer())
  // Header values are attacker controlled: clean and shorten them instead of trusting them. HTML bodies are not stored.
  const clean = (value, max) =>
    String(value || '')
      .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
      .trim()
      .slice(0, max)
  await ensureClient(env, email, clean(parsed.from?.name, 120))
  await saveMessage(env, {
    email,
    direction: 'inbound',
    subject: clean(parsed.subject, 200) || '(no subject)',
    text: clean(parsed.text, 20000),
    messageId: clean(message.headers.get('message-id'), 300),
    isRead: false,
  })
}
