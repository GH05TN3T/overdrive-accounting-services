// Starts the built Worker locally with a throwaway D1 database and R2 bucket. Nothing touches Cloudflare.
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { experimental_readRawConfig } from 'wrangler'

const wrangler = join('node_modules', 'wrangler', 'bin', 'wrangler.js')
const environment = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: 'true' }

export const ADMIN = { email: 'info@overdriveaccountingservices.com', password: 'local-test-password-123' }

function freePort() {
  return new Promise((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

function stop(child) {
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    } catch {
      /* already stopped */
    }
  } else {
    process.kill(-child.pid, 'SIGTERM')
  }
}

// The deployed configuration, plus a local R2 bucket so document handling is tested even while R2 is not enabled.
function testConfig(directory) {
  const { rawConfig } = experimental_readRawConfig({ config: resolve('wrangler.jsonc') })
  const config = {
    ...rawConfig,
    $schema: undefined,
    main: resolve(rawConfig.main),
    assets: { ...rawConfig.assets, directory: resolve(rawConfig.assets.directory) },
    r2_buckets: [{ binding: 'DOCUMENTS', bucket_name: 'overdrive' }],
  }
  const path = join(directory, 'wrangler.json')
  writeFileSync(path, JSON.stringify(config))
  return path
}

export async function startWorker({ vars = {} } = {}) {
  const state = mkdtempSync(join(tmpdir(), 'overdrive-test-'))
  const config = testConfig(state)
  execFileSync(
    process.execPath,
    [wrangler, 'd1', 'execute', 'overdrive', '--config', config, '--local', '--persist-to', state, '--file', 'cloudflare/schema.sql'],
    {
      env: environment,
      stdio: 'ignore',
    },
  )

  const port = await freePort()
  // Secrets are always overridden so a developer's .dev.vars can never send real email during tests.
  const settings = {
    ADMIN_PASSWORD: ADMIN.password,
    ADMIN_SESSION_SECRET: 'local-admin-secret-0123456789abcdef',
    TURNSTILE_SECRET_KEY: '',
    RESEND_API_KEY: '',
    CLIENT_PORTAL_ENABLED: 'false',
    ...vars,
  }
  const args = [
    wrangler,
    'dev',
    '--config',
    config,
    '--local',
    '--port',
    String(port),
    '--inspector-port',
    '0',
    '--persist-to',
    state,
    '--show-interactive-dev-session=false',
  ]
  for (const [key, value] of Object.entries(settings)) args.push('--var', `${key}:${value}`)
  const child = spawn(process.execPath, args, { env: environment, detached: process.platform !== 'win32' })
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))

  const base = `http://localhost:${port}`
  const deadline = Date.now() + 90000
  for (;;) {
    try {
      await fetch(`${base}/api/admin/session`)
      break
    } catch {
      if (Date.now() > deadline || child.exitCode !== null) {
        stop(child)
        throw new Error(`The local Worker did not start:\n${output}`)
      }
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }

  let lastAddress = 0
  let address = '203.0.113.1'

  return {
    base,
    output: () => output,
    // Rate limits are per address: use a new one to isolate a group of requests.
    newVisitor() {
      address = `203.0.113.${(++lastAddress % 250) + 1}`
    },
    async call(path, { method = 'GET', json, raw, form, cookie, origin = base, type } = {}) {
      const headers = { 'CF-Connecting-IP': address }
      if (json) headers['Content-Type'] = 'application/json'
      if (type) headers['Content-Type'] = type
      if (cookie) headers.Cookie = cookie
      if (origin && method !== 'GET') headers.Origin = origin
      const response = await fetch(base + path, { method, headers, body: json ? JSON.stringify(json) : (raw ?? form) })
      const text = await response.text()
      let body = text
      try {
        body = JSON.parse(text)
      } catch {
        /* not JSON */
      }
      const setCookie = response.headers.get('set-cookie') || ''
      return { status: response.status, body, headers: response.headers, setCookie, cookie: setCookie.split(';')[0] }
    },
    async close() {
      stop(child)
      await new Promise((resolve) => setTimeout(resolve, 500))
      try {
        rmSync(state, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
      } catch {
        /* Windows may keep the database locked briefly. */
      }
    },
  }
}
