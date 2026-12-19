/**
 * Revezamento do rachão (puro, testável).
 *
 * Fila: Player[][] — o primeiro da fila é o próximo a entrar.
 * Quem perde vai para o fim da fila. Se o vencedor também precisa sair
 * (pela regra escolhida), ele vai para trás do perdedor.
 * Time da fila incompleto é completado com jogadores de quem acabou de sair,
 * escolhidos para deixar o próximo jogo o mais equilibrado possível.
 */
import type { Player } from '../entities/player';
import { isGoalkeeper, playerStrength } from './teamDraft.ts';

export type RotationRule =
  | 'winner_stays'          // ganhador fica sempre
  | 'two_and_out'           // ganhou 2 seguidas, sai
  | 'goal_diff'             // só fica quem vence por X gols
  | 'progressive_goal_diff' // 1ª vitória basta; 2ª precisa de 2 gols, 3ª de 3...
  | 'revezamento';          // sai quem está há mais jogos em campo, independente do placar
export type Side = 'home' | 'away';

export interface RotationInput {
  home: Player[];
  away: Player[];
  queue: Player[][];
  winner: Side | 'draw';
  goalDiff: number;
  /** Vitórias seguidas do time que estava no lado `lastWinner`. */
  consecutiveWins: number;
  lastWinner: Side | null;
  rule: RotationRule;
  /** Usado na regra 'goal_diff'. */
  requiredGoalDiff?: number;
  /** O vencedor saiu de um desempate (par ou ímpar / pênaltis), não do placar. */
  tieBreak?: boolean;
  playersPerTeam: number;
  now?: Date;
}

export interface RotationPlan {
  home: Player[];
  away: Player[];
  queue: Player[][];
  /** Lado do time que continua em campo (null se os dois saíram). */
  stayingSide: Side | null;
  /** Lado que recebe o time da fila. */
  incomingSide: Side;
  winnerLeft: boolean;
  consecutiveWins: number;
  lastWinner: Side | null;
  /** Jogadores puxados de quem saiu para completar o time que entra. */
  borrowed: Player[];
}

/**
 * Decide se o vencedor precisa sair mesmo tendo ganhado.
 * `wins` já conta a vitória deste jogo; `goalDiff` é 0 quando decidido no desempate.
 */
export function winnerMustLeave(rule: RotationRule, wins: number, goalDiff: number, requiredGoalDiff = 2): boolean {
  switch (rule) {
    case 'two_and_out': return wins >= 2;
    case 'goal_diff': return goalDiff < requiredGoalDiff;
    // 1ª vitória basta (até no desempate); a 2ª seguida precisa de 2 gols, a 3ª de 3...
    case 'progressive_goal_diff': return wins >= 2 && goalDiff < wins;
    default: return false;
  }
}

/** Diferença de gols que o time em campo precisa para continuar no próximo jogo (0 = qualquer vitória). */
export function requiredDiffToStay(rule: RotationRule, consecutiveWins: number, requiredGoalDiff = 2): number {
  if (rule === 'goal_diff') return requiredGoalDiff;
  if (rule === 'progressive_goal_diff') return consecutiveWins + 1 >= 2 ? consecutiveWins + 1 : 0;
  return 0;
}

const sum = (t: Player[], now: Date) => t.reduce((s, p) => s + playerStrength(p, now), 0);

/**
 * Completa `team` até `size` com jogadores dos doadores (na ordem dada),
 * escolhendo a cada passo quem aproxima mais a força do adversário.
 */
export function completeTeam(
  team: Player[],
  opponent: Player[],
  donors: Player[][],
  size: number,
  now: Date = new Date(),
): { team: Player[]; donors: Player[][]; borrowed: Player[] } {
  const result = [...team];
  const pools = donors.map(d => [...d]);
  const borrowed: Player[] = [];
  const target = sum(opponent, now) * (size / Math.max(1, opponent.length));

  for (const pool of pools) {
    while (result.length < size && pool.length > 0) {
      const needsKeeper = !result.some(isGoalkeeper) && opponent.some(isGoalkeeper);
      let candidates = pool;
      if (needsKeeper && pool.some(isGoalkeeper)) candidates = pool.filter(isGoalkeeper);
      else if (result.some(isGoalkeeper) && pool.some(p => !isGoalkeeper(p))) candidates = pool.filter(p => !isGoalkeeper(p));

      const current = sum(result, now);
      const remaining = size - result.length;
      // força média ideal para cada vaga restante
      const ideal = (target - current) / remaining;
      const pick = candidates.reduce((best, p) =>
        Math.abs(playerStrength(p, now) - ideal) < Math.abs(playerStrength(best, now) - ideal) ? p : best);
      result.push(pick);
      borrowed.push(pick);
      pool.splice(pool.indexOf(pick), 1);
    }
  }
  return { team: result, donors: pools, borrowed };
}

const queueHasTeams = (q: Player[][]) => q.some(t => t.length > 0);

export function planRotation(input: RotationInput): RotationPlan {
  const now = input.now ?? new Date();
  const queue = input.queue.filter(t => t.length > 0).map(t => [...t]);
  const { home, away } = input;
  let winner = input.winner;
  let forcedStay = false;
  // Revezamento: depois do 1º jogo, quem já estava em campo sai e quem chegou fica,
  // seja qual for o placar (todo mundo joga o mesmo tanto).
  if (input.rule === 'revezamento' && input.lastWinner && queueHasTeams(input.queue)) {
    winner = input.lastWinner === 'home' ? 'away' : 'home';
    forcedStay = true;
  }

  // Só dois times: joga de novo, mesmo confronto.
  if (queue.length === 0) {
    const wins = winner === 'draw' ? 0 : (winner === input.lastWinner ? input.consecutiveWins + 1 : 1);
    return {
      home, away, queue: [], stayingSide: winner === 'draw' ? null : winner,
      incomingSide: winner === 'home' ? 'away' : 'home', winnerLeft: false,
      consecutiveWins: wins, lastWinner: winner === 'draw' ? null : winner, borrowed: [],
    };
  }

  let staying: Player[];
  let stayingSide: Side | null;
  let incoming: Player[];
  let incomingSide: Side;
  let winnerLeft = false;
  let wins = 0;
  let lastWinner: Side | null = null;
  let outgoing: Player[][];

  if (winner === 'draw') {
    // Empate: os dois saem (casa primeiro); entram os dois primeiros da fila.
    outgoing = [home, away];
    queue.push(home, away);
    staying = queue.shift()!;
    incoming = queue.shift()!;
    stayingSide = null;
    incomingSide = 'away';
  } else {
    const loserSide: Side = winner === 'home' ? 'away' : 'home';
    const winnerTeam = winner === 'home' ? home : away;
    const loserTeam = winner === 'home' ? away : home;
    wins = forcedStay ? 1 : (winner === input.lastWinner ? input.consecutiveWins + 1 : 1);
    winnerLeft = forcedStay ? false
      : winnerMustLeave(input.rule, wins, input.tieBreak ? 0 : input.goalDiff, input.requiredGoalDiff);

    queue.push(loserTeam);
    outgoing = [loserTeam];
    if (winnerLeft) {
      queue.push(winnerTeam);
      outgoing.push(winnerTeam);
      staying = queue.shift()!;   // primeiro da fila ocupa o lado do vencedor
      incoming = queue.shift()!;
      wins = 0;
      lastWinner = null;
    } else {
      staying = winnerTeam;
      incoming = queue.shift()!;
      lastWinner = winner;
    }
    stayingSide = winnerLeft ? null : winner;
    // vencedor sai: o 1º da fila ocupa o lado dele e o 2º entra no lado do perdedor
    incomingSide = loserSide;
  }

  // Completa times incompletos com quem acabou de sair (ainda na fila).
  const size = Math.max(input.playersPerTeam, staying.length);
  const borrowed: Player[] = [];
  const fill = (team: Player[], opp: Player[]) => {
    if (team.length >= size) return team;
    const donorTeams = outgoing.filter(t => queue.includes(t));
    if (donorTeams.length === 0) return team;
    const r = completeTeam(team, opp, donorTeams, size, now);
    donorTeams.forEach((t, i) => { queue[queue.indexOf(t)] = r.donors[i]; outgoing[outgoing.indexOf(t)] = r.donors[i]; });
    borrowed.push(...r.borrowed);
    return r.team;
  };
  staying = fill(staying, incoming);
  incoming = fill(incoming, staying);

  const nextHome = (stayingSide ?? (incomingSide === 'away' ? 'home' : 'away')) === 'home' ? staying : incoming;
  const nextAway = nextHome === staying ? incoming : staying;

  return {
    home: nextHome,
    away: nextAway,
    queue: queue.filter(t => t.length > 0),
    stayingSide,
    incomingSide,
    winnerLeft,
    consecutiveWins: wins,
    lastWinner,
    borrowed,
  };
}

/**
 * Aplica a edição manual do time que entra: quem foi adicionado sai da fila,
 * quem foi removido volta para o fim da fila (completa o último time parcial).
 */
export function applyIncomingEdit(
  planned: Player[],
  edited: Player[],
  queue: Player[][],
  playersPerTeam: number,
): Player[][] {
  const addedIds = new Set(edited.filter(p => !planned.some(x => x.id === p.id)).map(p => p.id));
  const removed = planned.filter(p => !edited.some(x => x.id === p.id));
  const next = queue.map(t => t.filter(p => !addedIds.has(p.id))).filter(t => t.length > 0);
  for (const p of removed) {
    const last = next[next.length - 1];
    if (last && last.length < playersPerTeam) last.push(p);
    else next.push([p]);
  }
  return next;
}
