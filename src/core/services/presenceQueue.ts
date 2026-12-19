/**
 * Lista de presença com prioridade.
 *
 * Regra:
 * - Quem confirmou ANTES do prazo entra na ordem: associados, depois pagantes,
 *   depois convidados; dentro de cada tipo, por ordem de chegada.
 *   (Assim um associado que confirma tarde, mas dentro do prazo, empurra o
 *   último convidado/pagante para a espera.)
 * - Quem confirmou DEPOIS do prazo entra no fim, por ordem de chegada,
 *   seja qual for o tipo.
 * - As primeiras `slots` pessoas são as vagas (os 2 times que começam);
 *   o resto é a espera, que vira a fila do rachão na mesma ordem.
 */

export type MemberType = 'associado' | 'pagante' | 'convidado';

export const MEMBER_TYPES: Record<MemberType, { label: string; short: string; rank: number }> = {
  associado: { label: 'Associado',         short: 'ASSOC', rank: 0 },
  pagante:   { label: 'Pagante por jogo',  short: 'PAG',   rank: 1 },
  convidado: { label: 'Convidado',         short: 'CONV',  rank: 2 },
};

export function normalizeMemberType(t: unknown, isMensalista?: boolean): MemberType {
  if (t === 'associado' || t === 'pagante' || t === 'convidado') return t;
  return isMensalista ? 'associado' : 'pagante';
}

export interface PresenceEntry {
  playerId: string;
  type: MemberType;
  /** Quando confirmou (ISO ou Date). Sem data = conta como agora. */
  confirmedAt: string | Date | null | undefined;
}

export interface PresenceListItem extends PresenceEntry {
  position: number;      // 1-based, na lista final
  inSlot: boolean;       // está nas vagas
  late: boolean;         // confirmou depois do prazo
}

export interface PresenceList {
  items: PresenceListItem[];
  starters: string[];
  waiting: string[];
}

const time = (d: PresenceEntry['confirmedAt'], fallback: number) => {
  if (!d) return fallback;
  const t = new Date(d).getTime();
  return Number.isFinite(t) ? t : fallback;
};

export function buildPresenceList(
  entries: PresenceEntry[],
  slots: number,
  deadline?: Date | null,
  now: Date = new Date(),
): PresenceList {
  const seen = new Set<string>();
  const list = entries.filter(e => e?.playerId && !seen.has(e.playerId) && seen.add(e.playerId));
  const cut = deadline ? deadline.getTime() : Infinity;
  const nowT = now.getTime();

  const withMeta = list.map((e, idx) => {
    const t = time(e.confirmedAt, nowT);
    return { e, t, idx, late: t > cut };
  });

  withMeta.sort((a, b) => {
    if (a.late !== b.late) return a.late ? 1 : -1;
    if (!a.late) {
      const r = MEMBER_TYPES[a.e.type].rank - MEMBER_TYPES[b.e.type].rank;
      if (r !== 0) return r;
    }
    return a.t - b.t || a.idx - b.idx;
  });

  const n = Math.max(0, Math.floor(slots));
  const items = withMeta.map((m, i) => ({ ...m.e, position: i + 1, inSlot: i < n, late: m.late }));
  return {
    items,
    starters: items.filter(i => i.inSlot).map(i => i.playerId),
    waiting: items.filter(i => !i.inSlot).map(i => i.playerId),
  };
}

/**
 * Fuso do clube. A hora do jogo é "hora de parede" (08:00 no campo); o servidor roda em UTC,
 * então tudo que vira instante passa por aqui. Configurável por NEXT_PUBLIC_APP_TIMEZONE.
 */
export const APP_TIMEZONE =
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_APP_TIMEZONE) || 'America/Cuiaba';

function tzOffsetMs(at: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(at));
  const n = (t: string) => Number(parts.find(p => p.type === t)?.value);
  return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - at;
}

/** Dia (YYYY-MM-DD) de um instante no fuso do clube. */
export function dayInTz(d: Date, tz = APP_TIMEZONE): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** "2026-12-21" + "08:00" no fuso do clube → instante. */
export function zonedTime(day: string, hm: string, tz = APP_TIMEZONE): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [h, mi] = hm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const first = guess - tzOffsetMs(guess, tz);
  return new Date(guess - tzOffsetMs(first, tz));
}

/**
 * Início da partida a partir de `date` (dia ou timestamp) e `start_time` (HH:MM, hora local do clube).
 * Sem `start_time`, usa o próprio timestamp.
 */
export function matchStart(date?: string | null, startTime?: string | null, tz = APP_TIMEZONE): Date | null {
  if (!date) return null;
  const raw = String(date);
  const hm = /^\d{1,2}:\d{2}/.test(startTime ?? '') ? String(startTime).slice(0, 5).padStart(5, '0') : null;
  if (!hm) { const d = new Date(raw); return Number.isFinite(d.getTime()) ? d : null; }
  const day = raw.length > 10 ? dayInTz(new Date(raw), tz) : raw.slice(0, 10);
  const d = zonedTime(day, hm, tz);
  return Number.isFinite(d.getTime()) ? d : null;
}

/** Prazo da prioridade: início da partida menos N horas. */
export function priorityDeadline(start: Date | null, hours: number | null | undefined): Date | null {
  if (!start) return null;
  const h = hours == null ? 2 : Math.max(0, hours);
  return new Date(start.getTime() - h * 3600_000);
}
