import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Player } from '../../entities/player';
import { buildPresenceList, matchStart, priorityDeadline } from '../presenceQueue.ts';
import { draftWithStarters, seededRng } from '../teamDraft.ts';

const at = (h: number, m = 0) => new Date(2026, 11, 20, h, m).toISOString();

test('associados primeiro, depois pagantes, depois convidados, cada um por chegada', () => {
  const r = buildPresenceList([
    { playerId: 'c1', type: 'convidado', confirmedAt: at(8) },
    { playerId: 'p1', type: 'pagante',   confirmedAt: at(9) },
    { playerId: 'a2', type: 'associado', confirmedAt: at(11) },
    { playerId: 'a1', type: 'associado', confirmedAt: at(10) },
    { playerId: 'p2', type: 'pagante',   confirmedAt: at(8, 30) },
  ], 3);
  assert.deepEqual(r.items.map(i => i.playerId), ['a1', 'a2', 'p2', 'p1', 'c1']);
  assert.deepEqual(r.starters, ['a1', 'a2', 'p2']);
  assert.deepEqual(r.waiting, ['p1', 'c1']);
});

test('associado que chega tarde (dentro do prazo) empurra o último para a espera', () => {
  const base = Array.from({ length: 12 }, (_, i) => ({ playerId: `g${i}`, type: 'convidado' as const, confirmedAt: at(8, i) }));
  const r = buildPresenceList([...base, { playerId: 'assoc', type: 'associado', confirmedAt: at(15) }], 12, new Date(2026, 11, 20, 18));
  assert.equal(r.starters[0], 'assoc');
  assert.deepEqual(r.waiting, ['g11']);
});

test('depois do prazo, associado vai para o fim (não tira ninguém)', () => {
  const base = Array.from({ length: 12 }, (_, i) => ({ playerId: `g${i}`, type: 'pagante' as const, confirmedAt: at(8, i) }));
  const r = buildPresenceList([...base, { playerId: 'assoc', type: 'associado', confirmedAt: at(19) }], 12, new Date(2026, 11, 20, 18));
  assert.deepEqual(r.waiting, ['assoc']);
  assert.equal(r.items.at(-1)!.late, true);
});

test('vagas seguem o tamanho da partida (futsal 5x5 = 10 vagas)', () => {
  const list = Array.from({ length: 14 }, (_, i) => ({ playerId: `x${i}`, type: 'pagante' as const, confirmedAt: at(8, i) }));
  const r = buildPresenceList(list, 10);
  assert.equal(r.starters.length, 10);
  assert.equal(r.waiting.length, 4);
});

test('prazo = início menos N horas, no fuso do clube (Cuiabá, UTC-4)', () => {
  const s = matchStart('2026-12-20', '08:00', 'America/Cuiaba')!;
  assert.equal(s.toISOString(), '2026-12-20T12:00:00.000Z');
  assert.equal(priorityDeadline(s, 2)!.toISOString(), '2026-12-20T10:00:00.000Z');
  // timestamp completo + hora: o dia vem do fuso do clube (21h local = 01h UTC do dia seguinte)
  assert.equal(matchStart('2026-12-21T01:00:00Z', '21:00', 'America/Cuiaba')!.toISOString(), '2026-12-21T01:00:00.000Z');
  assert.equal(matchStart('2026-12-20', '08:00', 'America/Sao_Paulo')!.toISOString(), '2026-12-20T11:00:00.000Z');
});

test('sorteio com vagas: só os primeiros da lista começam jogando', () => {
  const rng = seededRng(3);
  const players: Player[] = Array.from({ length: 17 }, (_, i) => ({
    id: `p${i}`, group_id: 'g', name: `P${i}`, rating: 3, skill_level: 1 + Math.floor(rng() * 10),
    posicao_principal: ['ZAG', 'MC', 'CA', 'VOL', 'PD', 'SA'][i % 6], positions: [], status: 'Ativo', is_mensalista: false,
  } as Player));
  for (let s = 1; s <= 30; s++) {
    const r = draftWithStarters(players, { playersPerTeam: 6, rng: seededRng(s) });
    const starters = new Set([...r.teams[0], ...r.teams[1]].map(p => p.id));
    assert.equal(starters.size, 12);
    for (let i = 0; i < 12; i++) assert.ok(starters.has(`p${i}`), `p${i} deveria começar`);
    assert.equal(r.teams.flat().length, 17);
    assert.equal(r.teams.length, 3); // 5 da espera = 1 time (incompleto)
  }
});
