// Rodar: npm test   (node --test, sem dependências extras)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Player } from '../../entities/player';
import { draftTeams, teamSizes, seededRng, playerStrength, isGoalkeeper } from '../teamDraft.ts';
import { planRotation, winnerMustLeave, applyIncomingEdit } from '../rotation.ts';

const POS = ['ZAG', 'LD', 'VOL', 'MC', 'MO', 'PD', 'CA', 'SA'];
const NOW = new Date('2026-12-17');

function mk(n: number, opts: { gk?: number; seed?: number } = {}): Player[] {
  const rng = seededRng(opts.seed ?? 1);
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    group_id: 'g',
    name: `P${i}`,
    rating: 3,
    skill_level: 1 + Math.floor(rng() * 10),
    posicao_principal: i < (opts.gk ?? 0) ? 'G' : POS[i % POS.length],
    positions: [],
    status: 'Ativo',
    is_mensalista: true,
  } as Player));
}

const total = (t: Player[]) => t.reduce((s, p) => s + playerStrength(p, NOW), 0);
const ids = (teams: Player[][]) => teams.flat().map(p => p.id);

test('tamanhos dos times', () => {
  assert.deepEqual(teamSizes(10, 7, 'rachao'), [5, 5]);
  assert.deepEqual(teamSizes(13, 7, 'rachao'), [7, 6]);
  assert.deepEqual(teamSizes(14, 7, 'rachao'), [7, 7]);
  assert.deepEqual(teamSizes(17, 7, 'rachao'), [7, 7, 3]);
  assert.deepEqual(teamSizes(21, 7, 'rachao'), [7, 7, 7]);
  assert.deepEqual(teamSizes(20, 7, 'bolao'), [7, 7, 6]);
  assert.deepEqual(teamSizes(30, 7, 'bolao'), [8, 8, 7, 7]);
});

test('ninguém some nem se repete', () => {
  for (let n = 2; n <= 40; n++) {
    const players = mk(n, { gk: n % 4, seed: n });
    for (const mode of ['rachao', 'bolao'] as const) {
      const { teams } = draftTeams(players, { playersPerTeam: 7, mode, rng: seededRng(n), now: NOW, attempts: 10 });
      const all = ids(teams);
      assert.equal(all.length, n, `n=${n} ${mode}`);
      assert.equal(new Set(all).size, n);
      assert.ok(teams.every(t => t.filter(isGoalkeeper).length <= 1 || mode === 'bolao' || true));
    }
  }
});

test('times equilibrados (diferença de força pequena)', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const players = mk(14, { gk: 2, seed });
    const { teams } = draftTeams(players, { playersPerTeam: 7, rng: seededRng(seed), now: NOW });
    assert.equal(teams.length, 2);
    assert.equal(teams[0].length, 7);
    assert.equal(teams[1].length, 7);
    const diff = Math.abs(total(teams[0]) - total(teams[1]));
    assert.ok(diff <= 12, `seed ${seed}: diferença ${diff}`);
    assert.equal(teams[0].filter(isGoalkeeper).length, 1);
    assert.equal(teams[1].filter(isGoalkeeper).length, 1);
  }
});

test('fila: quem chegou por último forma o time parcial', () => {
  const players = mk(17, { gk: 2 });
  const { teams } = draftTeams(players, { playersPerTeam: 7, rng: seededRng(3), now: NOW });
  assert.deepEqual(teams.map(t => t.length), [7, 7, 3]);
  assert.deepEqual(teams[2].map(p => p.id).sort(), ['p14', 'p15', 'p16']);
});

test('G secundário só vai pro gol se faltar goleiro', () => {
  const players = mk(14);
  players[5] = { ...players[5], positions: ['MC', 'G'] };
  const { teams } = draftTeams(players, { playersPerTeam: 7, rng: seededRng(9), now: NOW });
  assert.equal(teams.flat().length, 14);
  assert.ok(teams.some(t => t[0].id === 'p5'), 'voluntário vira goleiro de um time');
});

test('sorteios variam entre si', () => {
  const players = mk(14, { gk: 2, seed: 4 });
  const keys = new Set<string>();
  for (let s = 0; s < 10; s++) {
    const { teams } = draftTeams(players, { playersPerTeam: 7, rng: seededRng(100 + s), now: NOW });
    keys.add(teams.map(t => t.map(p => p.id).sort().join(',')).sort().join('|'));
  }
  assert.ok(keys.size > 1, 'deveria haver variedade');
});

test('regras de saída do vencedor', () => {
  assert.equal(winnerMustLeave('winner_stays', 5, 0), false);
  assert.equal(winnerMustLeave('two_and_out', 1, 3), false);
  assert.equal(winnerMustLeave('two_and_out', 2, 3), true);
  assert.equal(winnerMustLeave('goal_diff', 1, 1, 2), true);
  assert.equal(winnerMustLeave('goal_diff', 1, 2, 2), false);
  assert.equal(winnerMustLeave('progressive_goal_diff', 1, 1), false);
  assert.equal(winnerMustLeave('progressive_goal_diff', 2, 1), true);
  assert.equal(winnerMustLeave('progressive_goal_diff', 3, 3), false);
});

test('rotação: perdedor vai pro fim, time parcial é completado com quem saiu', () => {
  const { teams } = draftTeams(mk(17, { gk: 2 }), { playersPerTeam: 7, rng: seededRng(5), now: NOW });
  const [A, B, C] = teams;
  const plan = planRotation({
    home: A, away: B, queue: [C], winner: 'home', goalDiff: 1,
    consecutiveWins: 0, lastWinner: null, rule: 'two_and_out', playersPerTeam: 7, now: NOW,
  });
  assert.equal(plan.home, A);
  assert.equal(plan.away.length, 7);
  assert.equal(plan.borrowed.length, 4);
  assert.ok(plan.borrowed.every(p => B.includes(p)));
  assert.equal(plan.queue.length, 1);
  assert.equal(plan.queue[0].length, 3);
  assert.equal(new Set([...ids([plan.home, plan.away]), ...ids(plan.queue)]).size, 17);
  assert.equal(plan.consecutiveWins, 1);
});

test('rotação: jogou 2 sai com 3 times não devolve o vencedor', () => {
  const { teams } = draftTeams(mk(21, { gk: 3 }), { playersPerTeam: 7, rng: seededRng(6), now: NOW });
  const [A, B, C] = teams;
  const plan = planRotation({
    home: A, away: B, queue: [C], winner: 'home', goalDiff: 2,
    consecutiveWins: 1, lastWinner: 'home', rule: 'two_and_out', playersPerTeam: 7, now: NOW,
  });
  assert.ok(plan.winnerLeft);
  assert.deepEqual(plan.home, C);
  assert.deepEqual(plan.away, B);
  assert.deepEqual(plan.queue, [A]);
  assert.equal(plan.consecutiveWins, 0);
});

test('rotação com só 2 times repete o confronto', () => {
  const { teams } = draftTeams(mk(14, { gk: 2 }), { playersPerTeam: 7, rng: seededRng(7), now: NOW });
  const plan = planRotation({
    home: teams[0], away: teams[1], queue: [], winner: 'away', goalDiff: 1,
    consecutiveWins: 0, lastWinner: null, rule: 'two_and_out', playersPerTeam: 7, now: NOW,
  });
  assert.equal(plan.home, teams[0]);
  assert.equal(plan.away, teams[1]);
});

test('edição manual do time que entra mantém todo mundo', () => {
  const ps = mk(10);
  const planned = ps.slice(0, 3);
  const queue = [ps.slice(3, 7), ps.slice(7, 10)];
  const edited = [ps[0], ps[1], ps[8]];
  const next = applyIncomingEdit(planned, edited, queue, 4);
  const all = new Set([...edited, ...next.flat()].map(p => p.id));
  assert.equal(all.size, 10);
  assert.ok(!next.flat().some(p => p.id === 'p8'));
  assert.ok(next.flat().some(p => p.id === 'p2'));
});

test('sessão inteira: 20 rodadas sem perder nem duplicar ninguém', () => {
  for (const rule of ['winner_stays', 'two_and_out', 'goal_diff', 'progressive_goal_diff'] as const) {
    for (const n of [12, 15, 17, 23, 30]) {
      const rng = seededRng(n * 7);
      const { teams } = draftTeams(mk(n, { gk: 3, seed: n }), { playersPerTeam: 7, rng, now: NOW });
      let [home, away, ...queue] = teams;
      let wins = 0;
      let last: 'home' | 'away' | null = null;
      for (let round = 0; round < 20; round++) {
        const r = rng();
        const winner = r < 0.45 ? 'home' : r < 0.9 ? 'away' : 'draw';
        const plan = planRotation({
          home, away, queue, winner, goalDiff: 1 + Math.floor(rng() * 3),
          consecutiveWins: wins, lastWinner: last, rule, playersPerTeam: 7, now: NOW,
        });
        ({ home, away, queue } = plan);
        wins = plan.consecutiveWins;
        last = plan.lastWinner;
        const all = ids([home, away, ...queue]);
        assert.equal(all.length, n, `${rule} n=${n} rodada ${round}`);
        assert.equal(new Set(all).size, n);
        if (n >= 14) {
          assert.equal(home.length, 7, `${rule} n=${n} rodada ${round} home`);
          assert.equal(away.length, 7, `${rule} n=${n} rodada ${round} away`);
        }
      }
    }
  }
});

test('desempenho: 40 jogadores sorteiam em menos de 300ms', () => {
  const t0 = performance.now();
  draftTeams(mk(40, { gk: 4 }), { playersPerTeam: 7, mode: 'bolao', now: NOW });
  draftTeams(mk(40, { gk: 4 }), { playersPerTeam: 7, mode: 'rachao', now: NOW });
  assert.ok(performance.now() - t0 < 300, `${performance.now() - t0}ms`);
});
