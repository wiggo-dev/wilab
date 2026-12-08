import { apiKeyAdapter } from './adapter'
import { getJson, trimBase } from './upstream-request'

type QbittorrentTransferInfo = {
  dl_info_speed?: number
  up_info_speed?: number
}

function formatSpeed(bytesPerSec: number): string {
  if (bytesPerSec >= 1024 * 1024) {
    return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`
  }
  if (bytesPerSec >= 1024) {
    return `${Math.round(bytesPerSec / 1024)} KB/s`
  }
  return `${Math.round(bytesPerSec)} B/s`
}

export async function fetchQbittorrentGlance(
  serviceUrl: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const base = trimBase(serviceUrl)
  const headers: Record<string, string> = {}
  const trimmed = apiKey.trim()
  if (trimmed) {
    headers.Cookie = trimmed.startsWith('SID=') ? trimmed : `SID=${trimmed}`
  }

  const info = await getJson<QbittorrentTransferInfo>(`${base}/api/v2/transfer/info`, {
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    fetch: fetchImpl,
    label: 'qBittorrent',
  })

  const dl = info.dl_info_speed ?? 0
  if (dl > 0) {
    return `↓ ${formatSpeed(dl)}`
  }
  return 'Idle'
}

export const qbittorrentAdapter = apiKeyAdapter('qbittorrent', fetchQbittorrentGlance)
