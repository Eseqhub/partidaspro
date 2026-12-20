// Envio de Web Push no servidor (usado pela rota /api/push/send e pelos avisos de presença).
import webpush from 'web-push';
import { supabase } from '@/infra/supabase/client';

const VAPID_PUBLIC  = process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:contato@partidaspro.app';

let configured = false;
export function pushConfigured(): boolean {
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) return false;
  if (!configured) { webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE); configured = true; }
  return true;
}

export interface PushPayload { title: string; body?: string; url?: string; tag?: string }

/** Envia para todos os aparelhos inscritos (de um clube, ou de todos com `all`). */
export async function sendPushToGroup(
  target: { groupId?: string | null; all?: boolean },
  payload: PushPayload,
  excludeEndpoint?: string | null,
): Promise<{ total: number; removed: number }> {
  if (!pushConfigured()) throw new Error('VAPID não configurado no servidor');
  let query = supabase.from('push_subscriptions').select('*');
  if (!target.all) query = query.eq('group_id', target.groupId);
  const { data: subs, error } = await query;
  if (error) throw error;

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body ?? '',
    url: payload.url ?? '/dashboard',
    tag: payload.tag ?? 'match-update',
  });

  // o mesmo aparelho pode estar inscrito em vários clubes: manda uma vez só
  const unique = new Map((subs ?? []).map((s: any) => [s.endpoint, s]));
  const stale: string[] = [];
  await Promise.all([...unique.values()].map(async (s: any) => {
    if (excludeEndpoint && s.endpoint === excludeEndpoint) return;
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 60 * 60 * 12, urgency: 'high' });
    } catch (err: any) {
      if (err?.statusCode === 404 || err?.statusCode === 410) stale.push(s.endpoint);
    }
  }));
  if (stale.length) await supabase.from('push_subscriptions').delete().in('endpoint', stale);
  return { total: unique.size, removed: stale.length };
}
