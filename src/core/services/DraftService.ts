import type { Player } from '../entities/player';
import { draftTeams, draftWithStarters, playerStrength, averageStrength } from './teamDraft.ts';

export interface DraftResult {
  homeTeam: Player[];
  awayTeam: Player[];
  /** Todos que não estão em campo (achatado, para listas). */
  waitingList: Player[];
  /** Todos os times sorteados (em campo + fila). */
  allTeams?: Player[][];
  /** Times da fila, em ordem de entrada. */
  queue?: Player[][];
  homeRating: number;
  awayRating: number;
}

/**
 * Fachada do sorteio usada pela UI. A lógica fica em `teamDraft.ts`
 * (equilíbrio) e `rotation.ts` (revezamento), ambas puras e testadas.
 */
export class DraftService {
  /** Força do jogador (≈10–110), usada para mostrar o nível do time. */
  calculatePowerLevel(player: Player): number {
    return playerStrength(player);
  }

  teamRating(team: Player[]): number {
    return averageStrength(team);
  }

  /**
   * Rachão: 2 times equilibrados em campo + fila de times.
   * Quem chegou por último (ordem da lista) forma o time parcial da fila.
   */
  balanceTeams(players: Player[], playersPerTeam = 7): DraftResult {
    // os primeiros da lista (vagas) começam jogando; a espera forma a fila
    const { teams } = draftWithStarters(players, { playersPerTeam, mode: 'rachao' });
    const [homeTeam = [], awayTeam = [], ...queue] = teams;
    return {
      homeTeam,
      awayTeam,
      queue,
      waitingList: queue.flat(),
      allTeams: teams,
      homeRating: averageStrength(homeTeam),
      awayRating: averageStrength(awayTeam),
    };
  }

  /** Bolão: todos jogam, N times de tamanho igual, todos equilibrados. */
  generateBolao(players: Player[], targetPlayersPerTeam = 7): DraftResult {
    const { teams } = draftTeams(players, { playersPerTeam: targetPlayersPerTeam, mode: 'bolao' });
    const [homeTeam = [], awayTeam = [], ...rest] = teams;
    return {
      homeTeam,
      awayTeam,
      queue: rest,
      waitingList: rest.flat(),
      allTeams: teams,
      homeRating: averageStrength(homeTeam),
      awayRating: averageStrength(awayTeam),
    };
  }
}
