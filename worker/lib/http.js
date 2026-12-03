const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

const PAGE_CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "script-src 'self' https://challenges.cloudflare.com",
  "connect-src 'self' https://challenges.cloudflare.com",
  'frame-src https://challenges.cloudflare.com',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Security-Policy': API_CSP, ...extraHeaders },
  })
}

export function isLocalRequest(request) {
  const { hostname } = new URL(request.url)
  return hostname === 'localhost' || hostname === '127.0.0.1'
}

export function withSecurityHeaders(request, response) {
  const headers = new Headers(response.headers)
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()')
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  headers.set('X-Permitted-Cross-Domain-Policies', 'none')
  if (!isLocalRequest(request)) headers.set('Strict-Transport-Security', 'max-age=31536000')
  if (!headers.has('Content-Security-Policy')) headers.set('Content-Security-Policy', PAGE_CSP)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

// State-changing requests must prove they come from this site.
export function isSameOrigin(request) {
  const origin = request.headers.get('Origin')
  if (origin) return origin === new URL(request.url).origin
  return request.headers.get('Sec-Fetch-Site') === 'same-origin'
}

export function clientIp(request) {
  return request.headers.get('CF-Connecting-IP') || 'unknown'
}

export async function enforceRateLimit(request, env, binding, key) {
  const limiter = env[binding]
  if (!limiter) {
    if (isLocalRequest(request)) return
    console.error(`Rate limit binding ${binding} is missing.`)
    throw new HttpError(503, 'This service is temporarily unavailable.')
  }
  const { success } = await limiter.limit({ key })
  if (!success) throw new HttpError(429, 'Too many requests. Wait a minute and try again.')
}
