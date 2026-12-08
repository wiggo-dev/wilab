import { createHash, randomBytes } from 'node:crypto'
import { apiKeyAdapter } from './adapter'
import { trimBase } from './upstream-request'

export function haSensorsUrl(serviceUrl: string): string {
  return `${trimBase(serviceUrl)}/ha_sensors`
}

export type SlzbSensors = {
  zb_temp?: number
  zb_temp2?: string | number
}

export function parseZbTemp(sensors: SlzbSensors): number | null {
  if (typeof sensors.zb_temp === 'number' && !Number.isNaN(sensors.zb_temp)) {
    return sensors.zb_temp
  }

  if (sensors.zb_temp2 != null) {
    const parsed = typeof sensors.zb_temp2 === 'number' ? sensors.zb_temp2 : Number(sensors.zb_temp2)
    if (!Number.isNaN(parsed)) return parsed
  }

  return null
}

export function formatSlzbOsGlance(sensors: SlzbSensors): string {
  const temp = parseZbTemp(sensors)
  if (temp != null) {
    const rounded = Math.round(temp * 10) / 10
    return `${rounded}°C`
  }
  return 'Online'
}

function digestAuthorization(challenge: string, uri: string, credentials: string): string | null {
  const digest = /(?:^|,\s*)Digest\s+((?:\w[\w-]*\s*=\s*(?:"(?:[^"\\]|\\.)*"|[^\s,]+)\s*(?:,\s*|$))+)/i
    .exec(challenge)
  if (!digest) return null
  const parameters = new Map<string, string>()
  const directive = /([\w-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^\s,]+))/g
  for (const [, name, quoted, token] of digest[1].matchAll(directive)) {
    parameters.set(name.toLowerCase(), quoted?.replace(/\\(.)/g, '$1') ?? token)
  }

  const realm = parameters.get('realm')
  const nonce = parameters.get('nonce')
  const algorithm = parameters.get('algorithm')?.toLowerCase() ?? 'md5'
  const hashAlgorithm = algorithm.replace(/-sess$/, '')
  const qop = parameters.get('qop')
  if (realm === undefined || !nonce) return null
  if (qop !== undefined && !qop.split(',').some((value) => value.trim() === 'auth')) return null
  if (!['md5', 'sha-256', 'sha-512-256'].includes(hashAlgorithm)) return null
  if (parameters.get('userhash') === 'true') return null

  const hash = (value: string) => createHash(hashAlgorithm).update(value).digest('hex')
  const quote = (value: string) => `"${value.replace(/["\\]/g, '\\$&')}"`
  const separator = credentials.indexOf(':')
  const username = credentials.slice(0, separator)
  const password = credentials.slice(separator + 1)
  const clientNonce = randomBytes(16).toString('hex')
  const nonceCount = '00000001'
  const session = algorithm.endsWith('-sess')
  const credentialHash = hash(`${username}:${realm}:${password}`)
  const ha1 = session ? hash(`${credentialHash}:${nonce}:${clientNonce}`) : credentialHash
  const ha2 = hash(`GET:${uri}`)
  const response = qop
    ? hash(`${ha1}:${nonce}:${nonceCount}:${clientNonce}:auth:${ha2}`)
    : hash(`${ha1}:${nonce}:${ha2}`)

  const fields = [
    `username=${quote(username)}`,
    `realm=${quote(realm)}`,
    `nonce=${quote(nonce)}`,
    `uri=${quote(uri)}`,
    `response=${quote(response)}`,
    `algorithm=${algorithm.toUpperCase().replace(/-SESS$/, '-sess')}`,
  ]
  const opaque = parameters.get('opaque')
  if (opaque !== undefined) fields.push(`opaque=${quote(opaque)}`)
  if (qop) fields.push('qop=auth', `nc=${nonceCount}`)
  if (qop || session) fields.push(`cnonce=${quote(clientNonce)}`)
  return `Digest ${fields.join(', ')}`
}

export async function fetchSlzbOsGlance(
  serviceUrl: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const url = haSensorsUrl(serviceUrl)
  const headers = { Accept: 'application/json' }
  let response = await fetchImpl(url, { headers })

  if (response.status === 401) {
    await response.body?.cancel()
    if (!apiKey.includes(':')) {
      throw new Error('SLZB-OS requires the device web login in username:password format')
    }
    const target = new URL(response.url || url)
    const challenge = response.headers.get('www-authenticate') ?? ''
    if (target.origin === new URL(url).origin) {
      const digest = digestAuthorization(challenge, `${target.pathname}${target.search}`, apiKey)
      const basic = /(?:^|,\s*)Basic(?:\s|$)/i.test(challenge)
        ? `Basic ${Buffer.from(apiKey, 'utf8').toString('base64')}`
        : null
      const authorization = digest ?? basic
      if (authorization) {
        response = await fetchImpl(target.href, {
          headers: { ...headers, Authorization: authorization },
          redirect: 'manual',
        })
      }
    }
  }

  if (!response.ok) throw new Error(`SLZB-OS sensors failed: ${response.status}`)
  const sensors: SlzbSensors = await response.json()
  return formatSlzbOsGlance(sensors)
}

export const slzbOsAdapter = apiKeyAdapter('slzb-os', fetchSlzbOsGlance)
