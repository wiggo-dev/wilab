import { describe, expect, it, vi } from 'vitest'
import { extractJsonPath, fetchJsonGlance } from './json-glance'
import { fetchPaperlessGlance } from './paperless-ngx'
import { fetchPiholeGlance } from './pihole'
import { fetchProxmoxGlance } from './proxmox'
import { fetchQbittorrentGlance } from './qbittorrent'
import { fetchTautulliGlance } from './tautulli'
import { fetchTrueNasGlance } from './truenas'

function jsonResponse(payload: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as unknown as Response
}

describe('json-glance integration', () => {
  it('extracts nested dot-paths and formats with template or suffix', async () => {
    expect(extractJsonPath({ data: { users: [1, 2, 3] } }, 'data.users.1')).toBe(2)

    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ stats: { active: 12 } }))
    const text = await fetchJsonGlance(
      'http://custom.lab:8000',
      {
        path: '/api/stats',
        jsonPath: 'stats.active',
        label: '{value} online',
        authHeader: 'X-Api-Key: secret',
      },
      fetchMock,
    )

    expect(text).toBe('12 online')
    expect(fetchMock).toHaveBeenCalledWith(
      'http://custom.lab:8000/api/stats',
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-Api-Key': 'secret' }),
      }),
    )
  })
})

describe('Pi-hole integration', () => {
  it('reads v6 summary and falls back to v5', async () => {
    const v6Fetch = vi
      .fn()
      .mockResolvedValue(jsonResponse({ queries: { percent_blocked: 21.45 } }))
    expect(await fetchPiholeGlance('http://pi.hole', 'sid123', v6Fetch)).toBe('21.4% blocked')

    const v5Fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 404))
      .mockResolvedValueOnce(jsonResponse({ ads_percentage_today: '14.2' }))
    expect(await fetchPiholeGlance('http://pi.hole', 'tok', v5Fetch)).toBe('14.2% blocked')
  })
})

describe('Proxmox integration', () => {
  it('counts running non-template guests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        data: [
          { type: 'qemu', status: 'running', template: 0 },
          { type: 'lxc', status: 'stopped', template: 0 },
          { type: 'qemu', status: 'stopped', template: 1 },
        ],
      }),
    )
    expect(await fetchProxmoxGlance('https://pve.lab:8006', 'root@pam!wilab=secret', fetchMock)).toBe(
      '1/2 running',
    )
  })
})

describe('qBittorrent integration', () => {
  it('formats active download speed or Idle', async () => {
    const activeFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse({ dl_info_speed: 5 * 1024 * 1024 }))
    expect(await fetchQbittorrentGlance('http://qbit.lab:8080', '', activeFetch)).toBe('↓ 5.0 MB/s')

    const idleFetch = vi.fn().mockResolvedValue(jsonResponse({ dl_info_speed: 0 }))
    expect(await fetchQbittorrentGlance('http://qbit.lab:8080', '', idleFetch)).toBe('Idle')
  })
})

describe('Tautulli integration', () => {
  it('formats active streams or Idle', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ response: { result: 'success', data: { stream_count: '2' } } }))
    expect(await fetchTautulliGlance('http://tautulli.lab:8181', 'key', fetchMock)).toBe('2 streams')
  })
})

describe('Paperless-ngx integration', () => {
  it('returns total document count', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ count: 1240 }))
    expect(await fetchPaperlessGlance('http://paperless.lab:8000', 'tok', fetchMock)).toBe(
      '1,240 docs',
    )
  })
})

describe('TrueNAS integration', () => {
  it('reports healthy and unhealthy pool counts', async () => {
    const okFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse([{ healthy: true, status: 'ONLINE' }]))
    expect(await fetchTrueNasGlance('https://nas.lab', 'key', okFetch)).toBe('1/1 pools')

    const degradedFetch = vi.fn().mockResolvedValue(
      jsonResponse([
        { healthy: true, status: 'ONLINE' },
        { healthy: false, status: 'DEGRADED' },
      ]),
    )
    expect(await fetchTrueNasGlance('https://nas.lab', 'key', degradedFetch)).toBe(
      '1/2 pools unhealthy',
    )
  })
})
