import { getConfigStore } from '@/lib/config/store'
import { getGlanceEngine } from '@/lib/integrations/live'

export async function GET(request: Request) {
  const force = new URL(request.url).searchParams.get('force') === '1'
  const config = await getConfigStore().load()
  const live = await getGlanceEngine().get(config, { force })
  return Response.json(live)
}
