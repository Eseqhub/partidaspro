import { sendPushToGroup, pushConfigured } from '@/infra/services/pushServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Dispara push para todos os dispositivos inscritos de um grupo.
export async function POST(request: Request) {
  try {
    if (!pushConfigured()) {
      return Response.json({ error: 'VAPID não configurado no servidor' }, { status: 500 });
    }
    const { groupId, title, body, url, excludeEndpoint, all } = await request.json();
    if (!title || (!groupId && !all)) {
      return Response.json({ error: 'title e (groupId ou all) são obrigatórios' }, { status: 400 });
    }
    const r = await sendPushToGroup({ groupId, all }, { title, body, url }, excludeEndpoint);
    return Response.json({ ok: true, ...r });
  } catch (e: any) {
    return Response.json({ error: e?.message ?? 'erro' }, { status: 500 });
  }
}
