export const encoder = new TextEncoder()

// Maximum PBKDF2 iteration count supported by the Workers runtime.
const PBKDF2_ITERATIONS = 100000

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function sha256(value) {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
}

// Compares fixed-length digests so timing does not reveal the secret.
export async function safeEqual(left, right) {
  const [a, b] = await Promise.all([sha256(String(left)), sha256(String(right))])
  let difference = 0
  for (let index = 0; index < a.length; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index)
  return difference === 0
}

export async function verifyPassword(password, storedHash) {
  const [saltHex = '', expected = ''] = String(storedHash || '').split(':')
  const salt = new Uint8Array((saltHex.match(/[0-9a-f]{2}/g) || ['00']).map((byte) => parseInt(byte, 16)))
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' }, key, 256)
  return safeEqual(toHex(bits), expected)
}

export function randomHex(bytes) {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)))
}

export async function hmacHex(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)))
}
