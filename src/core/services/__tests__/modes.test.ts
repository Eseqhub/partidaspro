// Regras dos modos de jogo. Rodar: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Player } from '../../entities/player';
import { planRotation, winnerMustLeave, requiredDiffToStay, type RotationRule } from '../rotation.ts';
import { checkGoalEnd, rotationRuleFor, modeInfo, normalizeMode } from '../gameModes.ts';
import { TournamentService } from '../TournamentService.ts';
import { seededRng } from '../teamDraft.ts';

const team = (tag: string, n = 5): Player[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${tag}${i}`, group_id: 'g', name: `${tag}${i}`, rating: 3, skill_level: 5,
    posicao_principal: 'MC', positions: [], status: 'Ativo', is_mensalista: true,
  } as Player));
const tag = (t: Player[]) => t[0]?.id[0];

function play(rule: RotationRule, results: { w: 'home' | 'away' | 'draw'; diff: number; tb?: boolean }[]) {
  let home = team('A'), away = team('B'), queue = [team('C'), team('D')];
  let cw = 0, lw: 'home' | 'away' | null = null;
  const log: string[] = [];
  for (const r of results) {
    const p = planRotation({ home, away, queue, winner: r.w, goalDiff: r.diff, tieBreak: r.tb,
      consecutiveWins: cw, lastWinner: lw, rule, playersPerTeam: 5 });
    home = p.home; away = p.away; queue = p.queue; cw = p.consecutiveWins; lw = p.lastWinner;
    log.push(`${tag(home)}x${tag(away)}`);
  }
  return log;
}

test('desafio progressivo: 1ª vitória fica, inclusive no desempate', () => {
  assert.equal(winnerMustLeave('progressive_goal_diff', 1, 1), false);
  assert.equal(winnerMustLeave('progressive_goal_diff', 1, 0), false); // venceu no par ou ímpar
  assert.equal(winnerMustLeave('progressive_goal_diff', 2, 1), true);  // 2ª precisa de 2
  assert.equal(winnerMustLeave('progressive_goal_diff', 2, 2), false);
  assert.equal(winnerMustLeave('progressive_goal_diff', 3, 2), true);  // 3ª precisa de 3
  assert.equal(winnerMustLeave('progressive_goal_diff', 3, 3), false);
  assert.equal(winnerMustLeave('progressive_goal_diff', 4, 4), false);
});

test('desafio progressivo: placa de quanto precisa para ficar', () => {
  assert.equal(requiredDiffToStay('progressive_goal_diff', 0), 0);
  assert.equal(requiredDiffToStay('progressive_goal_diff', 1), 2);
  assert.equal(requiredDiffToStay('progressive_goal_diff', 2), 3);
  assert.equal(requiredDiffToStay('winner_stays', 5), 0);
});

test('desafio progressivo: sessão completa', () => {
  // A empata com B e ganha no desempate -> A fica (1 vitória)
  // A ganha de C por 2 -> fica (2 vitórias)
  // A ganha de D por 2 -> precisa de 3 -> A sai junto com D
  const log = play('progressive_goal_diff', [
    { w: 'home', diff: 0, tb: true },
    { w: 'home', diff: 2 },
    { w: 'home', diff: 2 },
  ]);
  assert.deepEqual(log, ['AxC', 'AxD', 'BxC']);
});

test('desafio progressivo: desafiante que vence vira o time da vez', () => {
  const log = play('progressive_goal_diff', [
    { w: 'home', diff: 1 },   // A fica
    { w: 'away', diff: 1 },   // C ganha de A -> C fica com 1 vitória
    { w: 'home', diff: 1 },   // C (agora no lado de A? não: C fica no lado away) ...
  ]);
  assert.equal(log[0], 'AxC');
  assert.equal(log[1], 'DxC');
});

test('revezamento: cada time joga 2 seguidas, ganhando ou perdendo', () => {
  const log = play('revezamento', [
    { w: 'home', diff: 3 },   // 1º jogo: B perde e sai -> A x C
    { w: 'home', diff: 5 },   // A já jogou 2: sai mesmo ganhando -> D x C
    { w: 'home', diff: 1 },   // C já jogou 2: sai -> D x B
    { w: 'draw', diff: 0 },   // D já jogou 2: sai -> A x B
  ]);
  assert.deepEqual(log, ['AxC', 'DxC', 'DxB', 'AxB']);
});

test('dois ou dez: acaba com 2 gols', () => {
  assert.deepEqual(checkGoalEnd('Dois ou Dez', 2, { home: 1, away: 0 }, { home: 1, away: 1 }), { ended: false, vira: false });
  assert.deepEqual(checkGoalEnd('Dois ou Dez', 2, { home: 1, away: 1 }, { home: 2, away: 1 }), { ended: true, vira: false });
});

test('vira-acaba: vira na metade (uma vez) e acaba no limite', () => {
  assert.equal(checkGoalEnd('Vira-Acaba', 4, { home: 1, away: 0 }, { home: 2, away: 0 }).vira, true);
  assert.equal(checkGoalEnd('Vira-Acaba', 4, { home: 2, away: 0 }, { home: 2, away: 1 }).vira, false);
  assert.equal(checkGoalEnd('Vira-Acaba', 4, { home: 2, away: 1 }, { home: 2, away: 2 }).vira, false);
  assert.equal(checkGoalEnd('Vira-Acaba', 4, { home: 3, away: 2 }, { home: 4, away: 2 }).ended, true);
});

test('rachão sem limite de gols nunca acaba pelo placar', () => {
  assert.equal(checkGoalEnd('Rachão', 0, { home: 9, away: 0 }, { home: 10, away: 0 }).ended, false);
});

test('regra efetiva por modo', () => {
  assert.equal(rotationRuleFor('Desafio Progressivo', 'winner_stays'), 'progressive_goal_diff');
  assert.equal(rotationRuleFor('Revezamento', 'two_and_out'), 'revezamento');
  assert.equal(rotationRuleFor('Dois ou Dez', 'goal_diff'), 'goal_diff');
  assert.equal(rotationRuleFor('Rachão', undefined), 'two_and_out');
  assert.equal(normalizeMode('Dez ou 2 Gols'), 'Dois ou Dez');
  assert.equal(modeInfo('Desafio Progressivo').drawPolicy, 'tiebreak');
});

test('bolão termina com campeão para qualquer sequência de resultados', () => {
  const svc = new TournamentService();
  for (let seed = 1; seed <= 200; seed++) {
    const rng = seededRng(seed);
    const n = 3 + (seed % 4);
    let st = svc.initBolao(Array.from({ length: n }, (_, i) => team(String.fromCharCode(65 + i), 4)));
    let games = 0;
    while (st.phase !== 'done' && games < 200) {
      const h = Math.floor(rng() * 4), a = Math.floor(rng() * 4);
      st = svc.processResult(st, h, a);
      games++;
    }
    assert.equal(st.phase, 'done', `seed ${seed}: não terminou`);
    assert.ok(st.championId, `seed ${seed}: sem campeão`);
    assert.equal(st.teams.filter(t => t.isChampion).length, 1);
  }
});
