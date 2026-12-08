import { apiKeyAdapter } from './adapter'
import { getJson, trimBase } from './upstream-request'

type ProxmoxResource = {
  type?: string
  status?: string
  template?: number
}

type ProxmoxResourcesResponse = {
  data?: ProxmoxResource[]
}

export async function fetchProxmoxGlance(
  serviceUrl: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const base = trimBase(serviceUrl)
  const token = apiKey.trim()
  const auth = token.startsWith('PVEAPIToken=') ? token : `PVEAPIToken=${token}`

  const body = await getJson<ProxmoxResourcesResponse>(
    `${base}/api2/json/cluster/resources?type=vm`,
    {
      headers: { Authorization: auth },
      fetch: fetchImpl,
      label: 'Proxmox',
    },
  )

  const guests = (body.data ?? []).filter((item) => !item.template)
  const running = guests.filter((item) => item.status === 'running').length
  return `${running}/${guests.length} running`
}

export const proxmoxAdapter = apiKeyAdapter('proxmox', fetchProxmoxGlance)
