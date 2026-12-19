/**
 * Modos de jogo do rachão (puro, testável).
 *
 * Cada modo diz: como o time em campo é trocado (regra de rotação),
 * o que acontece no empate e quando a partida acaba pelo placar.
 */
import type { RotationRule } from './rotation.ts';

export type PlayMode =
  | 'Rachão'
  | 'Revezamento'
  | 'Dois ou Dez'
  | 'Vira-Acaba'
  | 'Desafio Progressivo'
  | 'Bolão';

/** Regras que o organizador pode escolher nos modos que aceitam escolha. */
export type ChoosableRotation = 'winner_stays' | 'two_and_out' | 'goal_diff';

export interface ModeInfo {
  mode: PlayMode;
  label: string;
  /** Uma frase explicando o modo, para a tela de criação. */
  description: string;
  /** O organizador escolhe a regra de rotação? */
  choosesRotation: boolean;
  /** Empate: 'choose' = pode sair os dois ou desempatar; 'tiebreak' = sempre desempata. */
  drawPolicy: 'choose' | 'tiebreak';
  /** Fim pelo placar: 'none' | 'goal_limit' (acaba com N gols) | 'vira_acaba' (vira na metade, acaba com N). */
  goalEnd: 'none' | 'goal_limit' | 'vira_acaba';
  defaultGoalLimit: number;
  defaultDuration: number;
}

export const PLAY_MODES: ModeInfo[] = [
  {
    mode: 'Rachão', label: 'Rachão (Vencedor Fica)',
    description: 'Quem perde sai. Você escolhe quando o vencedor também sai.',
    choosesRotation: true, drawPolicy: 'choose', goalEnd: 'none', defaultGoalLimit: 0, defaultDuration: 10,
  },
  {
    mode: 'Desafio Progressivo', label: 'Desafio Progressivo (1, 2, 3 gols)',
    description: '1º jogo: quem ganha fica; empate vai para par ou ímpar ou pênalti. Para continuar, a 2ª vitória seguida precisa de 2 gols de diferença, a 3ª de 3, e assim por diante.',
    choosesRotation: false, drawPolicy: 'tiebreak', goalEnd: 'none', defaultGoalLimit: 0, defaultDuration: 10,
  },
  {
    mode: 'Dois ou Dez', label: 'Dois ou Dez',
    description: 'Acaba com 2 gols ou 10 minutos, o que vier primeiro.',
    choosesRotation: true, drawPolicy: 'choose', goalEnd: 'goal_limit', defaultGoalLimit: 2, defaultDuration: 10,
  },
  {
    mode: 'Vira-Acaba', label: 'Vira-Acaba',
    description: 'Troca de lado quando um time chega à metade dos gols e acaba quando alguém chega ao limite (ou no tempo).',
    choosesRotation: true, drawPolicy: 'choose', goalEnd: 'vira_acaba', defaultGoalLimit: 4, defaultDuration: 20,
  },
  {
    mode: 'Revezamento', label: 'Revezamento (todos jogam igual)',
    description: 'Cada time joga 2 partidas seguidas e sai, ganhando ou perdendo. No 1º jogo sai quem perde.',
    choosesRotation: false, drawPolicy: 'choose', goalEnd: 'none', defaultGoalLimit: 0, defaultDuration: 10,
  },
  {
    mode: 'Bolão', label: 'Bolão (Torneio)',
    description: 'Monta vários times; quem ganha fica, quem perde 2 vezes vai para a repescagem, até sair o campeão.',
    choosesRotation: false, drawPolicy: 'choose', goalEnd: 'none', defaultGoalLimit: 0, defaultDuration: 10,
  },
];

/** Converte valores antigos/variações para um modo conhecido. */
export function normalizeMode(raw: string | null | undefined): PlayMode {
  const v = (raw ?? '').trim();
  if (v === 'Dez ou 2 Gols' || v === 'Dez_ou_2_gols') return 'Dois ou Dez';
  const hit = PLAY_MODES.find(m => m.mode === v);
  return hit ? hit.mode : 'Rachão';
}

export function modeInfo(mode: string | null | undefined): ModeInfo {
  const m = normalizeMode(mode);
  return PLAY_MODES.find(x => x.mode === m)!;
}

/** Regra de rotação efetiva para o modo. */
export function rotationRuleFor(mode: string | null | undefined, chosen?: string | null): RotationRule {
  const m = normalizeMode(mode);
  if (m === 'Desafio Progressivo') return 'progressive_goal_diff';
  if (m === 'Revezamento') return 'revezamento';
  // compatibilidade: sessões antigas que escolhiam o progressivo como regra do Rachão
  if (chosen === 'progressive_goal_diff') return 'progressive_goal_diff';
  if (chosen === 'winner_stays' || chosen === 'two_and_out' || chosen === 'goal_diff') return chosen;
  return 'two_and_out';
}

export interface GoalCheck {
  /** A partida acabou pelo placar. */
  ended: boolean;
  /** Hora de trocar de lado (Vira-Acaba): avisar uma vez. */
  vira: boolean;
}

/**
 * Confere o placar depois de um gol.
 * `before` é o placar antes do gol, `after` depois.
 */
export function checkGoalEnd(
  mode: string | null | undefined,
  goalLimit: number,
  before: { home: number; away: number },
  after: { home: number; away: number },
): GoalCheck {
  const info = modeInfo(mode);
  const limit = Number(goalLimit) || 0;
  const top = Math.max(after.home, after.away);
  const ended = limit > 0 && top >= limit;
  if (info.goalEnd !== 'vira_acaba' || ended || limit < 2) return { ended, vira: false };
  const half = Math.ceil(limit / 2);
  const vira = Math.max(before.home, before.away) < half && top >= half;
  return { ended, vira };
}
