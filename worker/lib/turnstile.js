import { HttpError, isLocalRequest } from './http.js'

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
  } catch {
    throw failure
  }
  if (result.success !== true) throw failure
  if (!isLocalRequest(request) && result.hostname && result.hostname !== new URL(request.url).hostname) throw failure
}
