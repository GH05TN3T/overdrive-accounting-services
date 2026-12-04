import { HttpError, isLocalRequest } from './http.js'

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

function allowedHostnames(env) {
  return String(env.TURNSTILE_HOSTNAMES || '')
    .split(',')
    .map((hostname) => hostname.trim().toLowerCase())
    .filter(Boolean)
}

// Each protected form has its own action, so a token solved for one form cannot be spent on another.
export async function requireTurnstile(request, env, token, action) {
  const failure = new HttpError(400, 'Complete the security check and try again.')
  if (!env.TURNSTILE_SECRET_KEY) {
    if (isLocalRequest(request)) return
    console.error('TURNSTILE_SECRET_KEY is missing.')
    throw failure
  }
  if (typeof token !== 'string' || !token || token.length > 2048) throw failure
  const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token })
  const remoteIp = request.headers.get('CF-Connecting-IP')
  if (remoteIp) form.set('remoteip', remoteIp)
  let result
  try {
    const response = await fetch(SITEVERIFY_URL, { method: 'POST', body: form, signal: AbortSignal.timeout(10000) })
    if (!response.ok) throw new Error(`Siteverify answered ${response.status}`)
    result = await response.json()
  } catch (error) {
    console.error('Turnstile verification failed:', error.message)
    throw failure
  }
  // An empty allowlist rejects every token.
  if (result.success !== true || result.action !== action || !allowedHostnames(env).includes(result.hostname)) {
    console.warn('Turnstile rejected a token:', (result['error-codes'] || []).join(','), result.action, result.hostname)
    throw failure
  }
}
