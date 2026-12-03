import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { ADMIN, startWorker } from './helpers/server.mjs'

let worker

before(async () => {
  worker = await startWorker({ vars: { CLIENT_PORTAL_ENABLED: 'true' } })
})

after(() => worker?.close())

test('self-registration stays blocked when the portal is enabled', async () => {
  const body = { email: 'victim@test.local|9999999999999', password: 'password123', name: 'x' }
  assert.equal((await worker.call('/api/client/register', { method: 'POST', json: body })).status, 403)
})

test('client routes require a client session, and an admin session does not count', async () => {
  const login = await worker.call('/api/admin/login', { method: 'POST', json: ADMIN })
  const disguised = login.cookie.replace('overdrive_admin', 'overdrive_client')
  assert.equal((await worker.call('/api/client/overview')).status, 401)
  assert.equal((await worker.call('/api/client/overview', { cookie: disguised })).status, 401)
  assert.equal((await worker.call('/api/client/login', { method: 'POST', json: { email: 'no@test.local', password: 'x' } })).status, 401)
})
