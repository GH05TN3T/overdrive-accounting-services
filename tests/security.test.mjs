import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { ADMIN, startWorker } from './helpers/server.mjs'

let worker
let cookie

const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
const appointment = {
  name: 'Real Person',
  email: 'real@test.local',
  service: 'Payroll management',
  appointment_date: nextWeek,
  notes: 'hello',
}

function upload(name, content, declaredType, clientEmail = 'client@test.local') {
  const form = new FormData()
  form.append('file', new File([content], name, { type: declaredType }))
  form.append('client_email', clientEmail)
  form.append('is_published', 'true')
  return worker.call('/api/admin/documents', { method: 'POST', form, cookie })
}

before(async () => {
  worker = await startWorker()
  const login = await worker.call('/api/admin/login', { method: 'POST', json: ADMIN })
  assert.equal(login.status, 200)
  assert.match(login.setCookie, /^__Host-overdrive_admin=[0-9a-f]{64}; HttpOnly; Secure; SameSite=Strict/)
  cookie = login.cookie
})

after(() => worker?.close())

describe('access control', () => {
  test('admin data requires a real session', async () => {
    assert.equal((await worker.call('/api/admin/clients')).status, 401)
    assert.equal((await worker.call('/api/admin/clients', { cookie: `__Host-overdrive_admin=${'a'.repeat(64)}` })).status, 401)
    assert.equal((await worker.call('/api/admin/clients', { cookie })).status, 200)
  })

  test('state changes from other origins are blocked', async () => {
    for (const origin of ['', 'https://evil.example']) {
      assert.equal((await worker.call('/api/admin/logout', { method: 'POST', cookie, origin })).status, 403)
    }
  })

  test('the client portal API is disabled', async () => {
    for (const path of ['/api/client/register', '/api/client/login']) {
      assert.equal((await worker.call(path, { method: 'POST', json: {} })).status, 404)
    }
    assert.equal((await worker.call('/api/client/overview')).status, 404)
  })

  test('password guessing is rate limited', async () => {
    worker.newVisitor()
    const statuses = []
    for (let attempt = 0; attempt < 9; attempt++) {
      statuses.push((await worker.call('/api/admin/login', { method: 'POST', json: { ...ADMIN, password: 'wrong' } })).status)
    }
    assert.ok(statuses.includes(429), statuses.join(','))
    assert.ok(!statuses.includes(200))
  })
})

describe('headers', () => {
  test('pages get security headers, including on browser navigation', async () => {
    const response = await fetch(`${worker.base}/admin`, { headers: { Accept: 'text/html', 'Sec-Fetch-Mode': 'navigate' } })
    assert.match(response.headers.get('content-security-policy'), /default-src 'self'.*frame-ancestors 'none'/)
    assert.equal(response.headers.get('x-frame-options'), 'DENY')
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  })

  test('only read methods reach static assets', async () => {
    assert.equal((await worker.call('/', { method: 'POST' })).status, 405)
  })
})

describe('documents', () => {
  test('the server decides the content type', async () => {
    worker.newVisitor()
    const created = await upload('return.pdf', '%PDF-1.4 secret', 'text/html')
    assert.equal(created.status, 201)
    const path = `/api/admin/documents/${created.body.document.id}/download`
    const view = await worker.call(path, { cookie })
    assert.equal(view.headers.get('content-type'), 'application/pdf')
    assert.match(view.headers.get('content-security-policy'), /frame-ancestors 'none'/)
    assert.equal((await worker.call(path)).status, 401)
  })

  test('disguised and unsupported files are rejected', async () => {
    assert.equal((await upload('x.pdf', '<script>alert(1)</script>', 'text/html')).status, 415)
    assert.equal((await upload('x.html', '<b>', 'text/html')).status, 415)
    assert.equal((await upload('a.pdf', '%PDF', 'application/pdf', '../../x@y.com')).status, 400)
  })

  test('text files are downloaded in a sandbox and can be deleted', async () => {
    const created = await upload('notes.txt', '<script>1</script>', 'text/html')
    const id = created.body.document.id
    const view = await worker.call(`/api/admin/documents/${id}/download`, { cookie })
    assert.match(view.headers.get('content-disposition'), /^attachment/)
    assert.match(view.headers.get('content-security-policy'), /sandbox/)
    assert.equal((await worker.call(`/api/admin/documents/${id}`, { method: 'DELETE', cookie })).status, 200)
    assert.equal((await worker.call(`/api/admin/documents/${id}/download`, { cookie })).status, 404)
  })
})

describe('appointments', () => {
  let id

  test('the public form accepts a valid request', async () => {
    worker.newVisitor()
    const created = await worker.call('/api/appointments', { method: 'POST', json: appointment })
    assert.equal(created.status, 201)
    id = created.body.id
  })

  test('invalid input gets a clean 400', async () => {
    worker.newVisitor()
    for (const change of [{ email: 'a@b.com|999' }, { notes: 'x'.repeat(5000) }, { name: { a: 1 } }, { appointment_date: '2020-01-01' }]) {
      assert.equal((await worker.call('/api/appointments', { method: 'POST', json: { ...appointment, ...change } })).status, 400)
    }
    const broken = await worker.call('/api/appointments', { method: 'POST', raw: '{oops', type: 'application/json' })
    assert.equal(broken.status, 400)
    assert.equal(broken.body.error, 'The request is not valid JSON.')
  })

  test('the public form cannot rename an existing client', async () => {
    worker.newVisitor()
    await worker.call('/api/appointments', { method: 'POST', json: { ...appointment, name: 'HIJACKED' } })
    const list = await worker.call('/api/admin/clients', { cookie })
    assert.equal(list.body.clients.find((client) => client.email === appointment.email).name, 'Real Person')
  })

  test('form spam is rate limited', async () => {
    worker.newVisitor()
    const statuses = []
    for (let attempt = 0; attempt < 8; attempt++) {
      statuses.push((await worker.call('/api/appointments', { method: 'POST', json: appointment })).status)
    }
    assert.ok(statuses.includes(429), statuses.join(','))
  })

  test('admin updates are validated', async () => {
    worker.newVisitor()
    const patch = (target, json) => worker.call(`/api/admin/appointments/${target}`, { method: 'PATCH', cookie, json })
    assert.equal((await patch(id, { meeting_url: 'javascript:alert(1)' })).status, 400)
    assert.equal((await patch(id, { status: 'confirmed', appointment_time: '10:30', notify_client: false })).status, 200)
    assert.equal((await patch('missing', { status: 'new' })).status, 404)
  })

  test('a failed notification email is reported, not hidden', async () => {
    const result = await worker.call(`/api/admin/appointments/${id}`, { method: 'PATCH', cookie, json: { status: 'completed' } })
    assert.equal(result.status, 200)
    assert.equal(result.body.email_sent, false)
  })
})

describe('inbound email', () => {
  test('messages are stored without trusting their headers', async () => {
    const mail = [
      'From: "Sender" <mailer@test.local>',
      'To: info@test.local',
      'Subject: Hello inbox',
      'Message-ID: <1@test.local>',
      '',
      'Inbound body',
    ].join('\r\n')
    const delivered = await fetch(`${worker.base}/cdn-cgi/handler/email?from=mailer@test.local&to=info@test.local`, {
      method: 'POST',
      body: mail,
    })
    assert.equal(delivered.status, 200)
    const thread = await worker.call('/api/admin/messages?client_email=mailer@test.local', { cookie })
    assert.equal(thread.body.messages[0].subject, 'Hello inbox')
    assert.equal(thread.body.messages[0].body_html, undefined)
  })
})

describe('sign out', () => {
  test('revokes the session on the server', async () => {
    worker.newVisitor()
    await worker.call('/api/admin/logout', { method: 'POST', cookie })
    assert.equal((await worker.call('/api/admin/clients', { cookie })).status, 401)
  })
})
