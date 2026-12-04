import assert from 'node:assert/strict'
import { afterEach, describe, test } from 'node:test'
import { requireTurnstile } from '../worker/lib/turnstile.js'

// Siteverify is replaced by a stub: these tests never contact Cloudflare.
const realFetch = globalThis.fetch
const env = { TURNSTILE_SECRET_KEY: 'test-secret', TURNSTILE_HOSTNAMES: 'overdriveaccountingservices.com' }
const request = new Request('https://overdriveaccountingservices.com/api/appointments', { headers: { 'CF-Connecting-IP': '203.0.113.9' } })
const accepted = { success: true, action: 'appointment', hostname: 'overdriveaccountingservices.com' }

let calls = []
function siteverify(result, status = 200) {
  calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    if (result instanceof Error) throw result
    return Response.json(result, { status })
  }
}

const verify = (changes = {}) => requireTurnstile(changes.request || request, changes.env || env, changes.token ?? 'token', 'appointment')
const rejected = (changes) => assert.rejects(verify(changes), { status: 400 })

afterEach(() => (globalThis.fetch = realFetch))

describe('turnstile verification', () => {
  test('accepts a token for the right action and hostname', async () => {
    siteverify(accepted)
    await verify()
    const { url, options } = calls[0]
    assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
    assert.equal(options.method, 'POST')
    assert.deepEqual(Object.fromEntries(options.body), { secret: 'test-secret', response: 'token', remoteip: '203.0.113.9' })
    assert.ok(options.signal)
  })

  test('rejects failed, replayed or mismatched tokens', async () => {
    for (const result of [
      { success: false, 'error-codes': ['timeout-or-duplicate'] },
      { ...accepted, action: 'admin_login' },
      { ...accepted, action: undefined },
      { ...accepted, hostname: 'evil.example' },
      { ...accepted, hostname: undefined },
    ]) {
      siteverify(result)
      await rejected()
    }
  })

  test('rejects when the allowlist is empty', async () => {
    siteverify(accepted)
    await rejected({ env: { ...env, TURNSTILE_HOSTNAMES: '' } })
  })

  test('rejects when siteverify fails', async () => {
    siteverify(accepted, 500)
    await rejected()
    siteverify(new Error('network down'))
    await rejected()
  })

  test('never calls siteverify for missing or oversized tokens', async () => {
    siteverify(accepted)
    await rejected({ token: '' })
    await rejected({ token: 'x'.repeat(2049) })
    assert.equal(calls.length, 0)
  })

  test('fails closed without a secret, except on localhost', async () => {
    siteverify(accepted)
    await rejected({ env: {} })
    await verify({ env: {}, request: new Request('http://localhost:8787/api/appointments') })
    assert.equal(calls.length, 0)
  })
})
