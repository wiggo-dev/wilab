import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { testIntegrationConnection } from './test-connection'
import {
  fetchSlzbOsGlance,
  formatSlzbOsGlance,
  haSensorsUrl,
  parseZbTemp,
} from './slzb-os'

describe('slzb-os integration', () => {
  it('builds the ha_sensors url from a service base url', () => {
    expect(haSensorsUrl('http://slzb-06.local')).toBe('http://slzb-06.local/ha_sensors')
    expect(haSensorsUrl('http://192.168.1.50/')).toBe('http://192.168.1.50/ha_sensors')
  })

  it('parses zigbee radio temperature from sensor payload', () => {
    expect(parseZbTemp({ zb_temp: 32.7 })).toBe(32.7)
    expect(parseZbTemp({ zb_temp2: '34.2' })).toBe(34.2)
    expect(parseZbTemp({})).toBeNull()
  })

  it('formats temperature badge or online fallback', () => {
    expect(formatSlzbOsGlance({ zb_temp: 32.74 })).toBe('32.7°C')
    expect(formatSlzbOsGlance({})).toBe('Online')
  })

  it('connects to a coordinator that requires Digest authentication', async () => {
    const md5 = (value: string) => createHash('md5').update(value).digest('hex')
    const server = createServer((request, response) => {
      const authorization = request.headers.authorization ?? ''
      const clientNonce = /cnonce="([a-f0-9]+)"/.exec(authorization)?.[1]
      const digest = md5(
        `${md5('admin:SLZB-OS:demo:password')}:fixture-nonce:00000001:${clientNonce}:auth:${md5('GET:/ha_sensors')}`,
      )
      if (
        request.url === '/ha_sensors' &&
        authorization.startsWith('Digest ') &&
        clientNonce &&
        authorization.includes(`response="${digest}"`) &&
        authorization.includes('opaque="fixture-opaque"')
      ) {
        response.end(JSON.stringify({ zb_temp: 41.2 }))
        return
      }
      response.writeHead(401, {
        'WWW-Authenticate':
          'Digest realm="SLZB-OS", nonce="fixture-nonce", qop="auth,auth-int", opaque="fixture-opaque"',
      })
      response.end()
    })
    server.listen(0, '127.0.0.1')
    try {
      await once(server, 'listening')
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('Expected a TCP address')
      const result = await testIntegrationConnection(`http://127.0.0.1:${address.port}`, {
        kind: 'slzb-os',
        apiKey: 'admin:demo:password',
      })
      expect(result).toEqual({ ok: true, text: '41.2°C' })
    } finally {
      server.closeAllConnections()
      server.close()
    }
  })

  describe('fetchSlzbOsGlance', () => {
    const fetchMock = vi.fn()

    beforeEach(() => {
      fetchMock.mockReset()
      vi.stubGlobal('fetch', fetchMock)
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it('fetches ha_sensors and formats temperature', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({ zb_temp: 41.2, uptime: 508125 }),
      })

      const text = await fetchSlzbOsGlance('http://slzb-06.local', '')

      expect(fetchMock).toHaveBeenCalledWith(
        'http://slzb-06.local/ha_sensors',
        expect.objectContaining({
          headers: { Accept: 'application/json' },
        }),
      )
      expect(text).toBe('41.2°C')
    })

    it('sends basic auth when the coordinator requests it', async () => {
      fetchMock
        .mockResolvedValueOnce(new Response(null, {
          status: 401,
          headers: { 'WWW-Authenticate': 'Basic realm="SLZB-OS"' },
        }))
        .mockResolvedValueOnce(Response.json({ zb_temp: 30 }))

      await fetchSlzbOsGlance('http://slzb-06.local', 'admin:secret')

      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        'http://slzb-06.local/ha_sensors',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: `Basic ${Buffer.from('admin:secret', 'utf8').toString('base64')}`,
          }),
        }),
      )
    })

    it('explains which credentials to enter when the coordinator rejects a blank field', async () => {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }))

      await expect(fetchSlzbOsGlance('http://slzb-06.local', '')).rejects.toThrow(
        'device web login in username:password format',
      )
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })
  })
})
