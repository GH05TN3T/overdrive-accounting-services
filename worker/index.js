import { clientPortalEnabled } from './config.js'
import { HttpError, clientIp, enforceRateLimit, isLocalRequest, isSameOrigin, json, withSecurityHeaders } from './lib/http.js'
import { handleAdminApi } from './routes/admin.js'
import { handleClientApi } from './routes/client.js'
import { createAppointment } from './routes/public.js'
import { handleInboundEmail } from './services/mail.js'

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
