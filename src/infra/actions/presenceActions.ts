'use server';

import { accessFor, normalizeRole } from '@/core/services/clubAccess';
import { supabase } from '@/infra/supabase/client';
import { randomBytes } from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { sendPushToGroup } from '@/infra/services/pushServer';
import {
  buildPresenceList, normalizeMemberType, matchStart, priorityDeadline, MEMBER_TYPES, APP_TIMEZONE,
  type PresenceList,
} from '@/core/services/presenceQueue';

export async function generatePresenceLink(matchId: string, baseUrl: string): Promise<string> {
  const { data: match, error: matchError } = await supabase
    .from('matches')
    .select('id, invite_token')
    .eq('id', matchId)
    .single();

  if (matchError || !match) throw new Error('Partida não encontrada.');

  const token = match.invite_token || randomBytes(16).toString('hex');

  if (!match.invite_token) {
    const { error } = await supabase
      .from('matches')
      .update({ invite_token: token })
      .eq('id', matchId);
    if (error) throw new Error(`Falha ao gerar link: ${error.message}`);
  }

  return `${baseUrl}/partida/${matchId}/confirmar?token=${token}`;
}

export async function validatePresenceToken(
  matchId: string,
  token: string
): Promise<{ matchId: string; groupId: string } | null> {
  const { data, error } = await supabase
    .from('matches')
    .select('id, group_id, invite_token')
    .eq('id', matchId)
    .eq('invite_token', token)
    .maybeSingle();

  if (error || !data) return null;
  return { matchId: data.id, groupId: data.group_id };
}

export async function confirmPresenceLoggedIn(matchId: string, playerId: string): Promise<void> {
  const { error } = await supabase
    .from('match_presence')
    .upsert(
      { match_id: matchId, player_id: playerId, status: 'Confirmado', confirmed_at: new Date().toISOString() },
      { onConflict: 'match_id,player_id' }
    );

  if (error) throw new Error(`Falha ao confirmar presença: ${error.message}`);
}

export async function onboardAndConfirm(
  matchId: string,
  groupId: string,
  payload: { name: string; posicao_principal: string; skill_level: number; email?: string; phone?: string }
): Promise<{ success: boolean; playerId?: string; error?: string }> {
  try {
    const { data: player, error: playerError } = await supabase
      .from('players')
      .insert({
        name: payload.name.trim(),
        group_id: groupId,
        posicao_principal: payload.posicao_principal,
        positions: [payload.posicao_principal],
        skill_level: Math.max(1, Math.min(10, payload.skill_level)),
        rating: Math.max(1, Math.min(5, Math.round(payload.skill_level / 2))),
        email: payload.email?.trim() || null,
        phone: payload.phone?.trim() || null,
        member_type: 'convidado',
        status: 'Ativo',
        is_mensalista: false,
      })
      .select('id')
      .single();

    if (playerError) throw playerError;
    const r = await setMyPresence(matchId, { playerId: player.id }, true);
    if (!r.ok) throw new Error(r.error ?? 'Falha ao confirmar presença.');
    return { success: true, playerId: player.id };
  } catch (err: any) {
    return { success: false, error: err?.message ?? 'Erro desconhecido.' };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Confirmação com prioridade + avisos para o clube
// ─────────────────────────────────────────────────────────────────────────────


const FIELD_PPT: Record<string, number> = { 'Futsal 5x5': 5, 'Society 6x6': 6, 'Society 7x7': 7, 'Campo 11x11': 11 };

export interface MatchSlotsInfo { slots: number; deadline: string | null; start: string | null }

function slotsOf(m: any): number {
  if (m?.max_players && m.max_players > 0) return m.max_players;
  return (FIELD_PPT[m?.field_type ?? ''] ?? 7) * 2;
}

function whenLabel(start: Date | null): string {
  if (!start) return '';
  const d = start.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: APP_TIMEZONE });
  const h = start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: APP_TIMEZONE });
  return `${d.replace('.', '')} ${h}`;
}

/** Grava um aviso no clube (sininho do app) e manda para os celulares inscritos. */
export async function notifyGroup(n: {
  groupId: string; matchId?: string | null; kind: string; title: string; body?: string; url?: string;
}): Promise<void> {
  const { error } = await supabase.from('notifications').insert({
    group_id: n.groupId, match_id: n.matchId ?? null, kind: n.kind, title: n.title, body: n.body ?? null, url: n.url ?? null,
  });
  if (error) console.warn('[notifyGroup] aviso não gravado:', error.message);
  try {
    await sendPushToGroup({ groupId: n.groupId }, { title: n.title, body: n.body, url: n.url, tag: `${n.kind}-${n.matchId ?? ''}` });
  } catch (e: any) {
    console.warn('[notifyGroup] push não enviado:', e?.message);
  }
}

async function loadMatch(matchId: string) {
  const { data, error } = await supabase.from('matches').select('*').eq('id', matchId).maybeSingle();
  if (error || !data) throw new Error('Partida não encontrada.');
  return data as any;
}

/** Lista ordenada (vagas + espera) de uma partida. */
export async function getPresenceList(matchId: string): Promise<PresenceList & MatchSlotsInfo & { names: Record<string, string> }> {
  const m = await loadMatch(matchId);
  const { data: rows } = await supabase
    .from('match_presence')
    .select('player_id, status, confirmed_at, created_at, player:players(id, name, member_type, is_mensalista)')
    .eq('match_id', matchId);
  const start = matchStart(m.date, m.start_time);
  const deadline = priorityDeadline(start, m.priority_deadline_hours);
  const confirmed = (rows ?? []).filter((r: any) => (!r.status || r.status === 'Confirmado') && r.player);
  const list = buildPresenceList(
    confirmed.map((r: any) => ({
      playerId: r.player_id,
      type: normalizeMemberType(r.player.member_type, r.player.is_mensalista),
      confirmedAt: r.confirmed_at ?? r.created_at,
    })),
    slotsOf(m),
    deadline,
  );
  const names = Object.fromEntries(confirmed.map((r: any) => [r.player_id, r.player.name]));
  return { ...list, names, slots: slotsOf(m), deadline: deadline?.toISOString() ?? null, start: start?.toISOString() ?? null };
}

const digits = (s: string) => (s || '').replace(/\D/g, '');

/** Acha o jogador do clube: pela conta (token de login) ou pelo telefone do cadastro. */
async function resolvePlayer(groupId: string, who: { accessToken?: string; phone?: string }) {
  if (who.accessToken) {
    const { data: { user } } = await supabase.auth.getUser(who.accessToken);
    if (!user?.email) return { player: null, email: null };
    const { data } = await supabase.from('players').select('*').eq('group_id', groupId).ilike('email', user.email).limit(1).maybeSingle();
    return { player: data, email: user.email };
  }
  const ph = digits(who.phone ?? '');
  if (ph.length < 8) return { player: null, email: null };
  const { data } = await supabase.from('players').select('*').eq('group_id', groupId).not('phone', 'is', null);
  const tail = ph.slice(-8);
  const player = (data ?? []).find((p: any) => digits(p.phone).slice(-8) === tail) ?? null;
  return { player, email: null };
}

export interface MyPresence {
  ok: boolean;
  error?: string;
  needsRegister?: boolean;
  playerId?: string;
  playerName?: string;
  memberType?: string;
  state?: 'in' | 'waiting' | 'out';
  position?: number;
  confirmedCount?: number;
  slots?: number;
}

function stateFrom(list: PresenceList, playerId: string) {
  const it = list.items.find(i => i.playerId === playerId);
  if (!it) return { state: 'out' as const };
  return { state: it.inSlot ? 'in' as const : 'waiting' as const, position: it.position };
}

/** Situação do jogador nesta partida (sem alterar nada). */
export async function getMyPresence(matchId: string, who: { accessToken?: string; phone?: string }): Promise<MyPresence> {
  try {
    const m = await loadMatch(matchId);
    const { player } = await resolvePlayer(m.group_id, who);
    if (!player) return { ok: false, needsRegister: true };
    const list = await getPresenceList(matchId);
    return {
      ok: true, playerId: player.id, playerName: player.name,
      memberType: normalizeMemberType(player.member_type, player.is_mensalista),
      confirmedCount: list.items.length, slots: list.slots, ...stateFrom(list, player.id),
    };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? 'Erro.' };
  }
}

/** Confirma ou desconfirma a presença e avisa o clube. */
export async function setMyPresence(
  matchId: string,
  who: { accessToken?: string; phone?: string; playerId?: string },
  confirm: boolean,
): Promise<MyPresence> {
  try {
    const m = await loadMatch(matchId);
    if (m.status && m.status !== 'Agendada') return { ok: false, error: 'As confirmações desta partida já fecharam.' };

    let player: any = null;
    if (who.playerId) {
      const { data } = await supabase.from('players').select('*').eq('id', who.playerId).eq('group_id', m.group_id).maybeSingle();
      player = data;
    } else {
      player = (await resolvePlayer(m.group_id, who)).player;
    }
    if (!player) return { ok: false, needsRegister: true };

    const before = await getPresenceList(matchId);
    const wasIn = before.items.find(i => i.playerId === player.id);

    if (confirm) {
      if (!wasIn) {
        const { error } = await supabase.from('match_presence').upsert(
          { match_id: matchId, player_id: player.id, status: 'Confirmado', confirmed_at: new Date().toISOString() },
          { onConflict: 'match_id,player_id' },
        );
        if (error) throw new Error(`Falha ao confirmar presença: ${error.message}`);
      }
    } else if (wasIn) {
      const { error } = await supabase.from('match_presence').delete().eq('match_id', matchId).eq('player_id', player.id);
      if (error) throw new Error(`Falha ao desconfirmar: ${error.message}`);
    }

    const after = await getPresenceList(matchId);
    const type = normalizeMemberType(player.member_type, player.is_mensalista);
    const typeLabel = MEMBER_TYPES[type].label;
    const when = whenLabel(after.start ? new Date(after.start) : null);
    const url = `/partida/${matchId}/confirmar`;
    const filled = Math.min(after.items.length, after.slots);

    if (confirm && !wasIn) {
      const bumped = before.starters.filter(id => !after.starters.includes(id) && id !== player.id);
      const bumpedTxt = bumped.length ? ` · ${bumped.map(id => after.names[id]).join(', ')} foi para a espera` : '';
      const me = after.items.find(i => i.playerId === player.id);
      await notifyGroup({
        groupId: m.group_id, matchId, kind: 'presenca_confirmada', url,
        title: `${player.name} confirmou presença`,
        body: `${typeLabel} · ${me?.inSlot ? `${filled}/${after.slots} vagas` : `lista de espera (${me?.position}º)`}${when ? ` · ${when}` : ''}${bumpedTxt}`,
      });
      if (before.items.length < before.slots && after.items.length >= after.slots) {
        await notifyGroup({
          groupId: m.group_id, matchId, kind: 'vagas_lotadas', url,
          title: 'Vagas lotadas',
          body: `As ${after.slots} vagas${when ? ` de ${when}` : ''} estão preenchidas. Quem confirmar agora entra na espera.`,
        });
      }
    } else if (!confirm && wasIn) {
      const promoted = after.starters.filter(id => !before.starters.includes(id));
      await notifyGroup({
        groupId: m.group_id, matchId, kind: 'presenca_cancelada', url,
        title: `${player.name} desconfirmou`,
        body: wasIn.inSlot
          ? (promoted.length ? `${after.names[promoted[0]]} saiu da espera e entrou na vaga.` : `Abriu vaga: ${filled}/${after.slots}${when ? ` · ${when}` : ''}.`)
          : 'Saiu da lista de espera.',
      });
    }

    return {
      ok: true, playerId: player.id, playerName: player.name, memberType: type,
      confirmedCount: after.items.length, slots: after.slots, ...stateFrom(after, player.id),
    };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? 'Erro.' };
  }
}

/** Avisa o clube que uma partida foi criada e está aberta para confirmações. */
export async function announceMatch(matchId: string): Promise<void> {
  try {
    const m = await loadMatch(matchId);
    const start = matchStart(m.date, m.start_time);
    const when = whenLabel(start);
    await notifyGroup({
      groupId: m.group_id, matchId, kind: 'nova_partida', url: `/partida/${matchId}/confirmar`,
      title: `Nova partida${when ? `: ${when}` : ''}`,
      body: `${[m.modality || m.game_mode, m.location].filter(Boolean).join(' · ')}${m.location || m.game_mode ? ' · ' : ''}${slotsOf(m)} vagas. Toque para confirmar presença.`,
    });
  } catch (e: any) {
    console.warn('[announceMatch]', e?.message);
  }
}

export interface UpcomingMatch {
  matchId: string; groupId: string; groupName: string; start: string | null; location: string | null;
  mode: string | null; slots: number; confirmed: number; myState: 'in' | 'waiting' | 'out' | 'none';
  myPosition?: number; isOrganizer: boolean; groupSlug: string;
}

/** Partidas abertas dos clubes do usuário (como jogador, dono ou organizador). */
export async function getMyUpcoming(accessToken: string): Promise<{ upcoming: UpcomingMatch[]; groupIds: string[] }> {
  const { data: { user } } = await supabase.auth.getUser(accessToken);
  if (!user?.email) return { upcoming: [], groupIds: [] };

  const [mine, owned, roles] = await Promise.all([
    supabase.from('players').select('id, group_id').ilike('email', user.email),
    supabase.from('groups').select('id').eq('owner_id', user.id),
    // group_roles só é visível para o próprio e-mail: consulta com o login do usuário
    createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } }, auth: { persistSession: false },
    }).from('group_roles').select('group_id, role').ilike('user_email', user.email),
  ]);
  const playerByGroup = new Map((mine.data ?? []).map((p: any) => [p.group_id, p.id]));
  const orgGroups = new Set([...(owned.data ?? []).map((g: any) => g.id), ...(roles.data ?? []).filter((r: any) => accessFor(normalizeRole(r.role)).canManageMatches).map((r: any) => r.group_id)]);
  const memberGroups = new Set((roles.data ?? []).map((r: any) => r.group_id));
  const groupIds = [...new Set([...playerByGroup.keys(), ...orgGroups, ...memberGroups])];
  if (!groupIds.length) return { upcoming: [], groupIds };

  const { data: matches } = await supabase
    .from('matches')
    .select('id, group_id, date, start_time, location, game_mode, modality, status, max_players, field_type, priority_deadline_hours, group:groups!matches_group_id_fkey(name, slug)')
    .in('group_id', groupIds)
    .eq('status', 'Agendada')
    .order('date', { ascending: true })
    .limit(30);

  const now = Date.now() - 6 * 3600_000; // ainda mostra jogos que começaram há pouco
  const out: UpcomingMatch[] = [];
  for (const m of (matches ?? []) as any[]) {
    const start = matchStart(m.date, m.start_time);
    if (start && start.getTime() < now) continue;
    const list = await getPresenceList(m.id);
    const pid = playerByGroup.get(m.group_id);
    const it = pid ? list.items.find(i => i.playerId === pid) : undefined;
    out.push({
      matchId: m.id, groupId: m.group_id, groupName: m.group?.name ?? '', groupSlug: m.group?.slug ?? '',
      start: start?.toISOString() ?? null, location: m.location ?? null, mode: m.modality || m.game_mode || null,
      slots: list.slots, confirmed: list.items.length,
      myState: !pid ? 'none' : it ? (it.inSlot ? 'in' : 'waiting') : 'out', myPosition: it?.position,
      isOrganizer: orgGroups.has(m.group_id),
    });
  }
  return { upcoming: out, groupIds };
}

export interface ClubNotification {
  id: string; group_id: string; match_id: string | null; kind: string; title: string; body: string | null; url: string | null; created_at: string;
}

/** Avisos recentes dos clubes do usuário (sininho). */
export async function getMyNotifications(accessToken: string): Promise<{ groupIds: string[]; items: ClubNotification[] }> {
  const { data: { user } } = await supabase.auth.getUser(accessToken);
  if (!user?.email) return { groupIds: [], items: [] };
  const [mine, owned] = await Promise.all([
    supabase.from('players').select('group_id').ilike('email', user.email),
    supabase.from('groups').select('id').eq('owner_id', user.id),
  ]);
  const roles = await createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } }, auth: { persistSession: false },
  }).from('group_roles').select('group_id').ilike('user_email', user.email);
  const groupIds = [...new Set([
    ...(mine.data ?? []).map((p: any) => p.group_id),
    ...(owned.data ?? []).map((g: any) => g.id),
    ...(roles.data ?? []).map((r: any) => r.group_id),
  ])].filter(Boolean);
  if (!groupIds.length) return { groupIds, items: [] };
  const { data, error } = await supabase
    .from('notifications').select('*').in('group_id', groupIds)
    .order('created_at', { ascending: false }).limit(30);
  if (error) return { groupIds, items: [] };
  return { groupIds, items: (data ?? []) as ClubNotification[] };
}
