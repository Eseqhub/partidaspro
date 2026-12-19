/**
 * Motor de sorteio equilibrado (puro, sem dependências de framework).
 *
 * Como funciona:
 *  1. Define quantos times e de que tamanho (rachão: times completos + um time
 *     parcial com quem chegou por último; bolão: todos jogam, tamanhos iguais).
 *  2. Coloca 1 goleiro por time (posição principal "G"). Time sem goleiro recebe,
 *     se houver, um jogador que marcou "G" como posição secundária.
 *  3. Distribui os jogadores de linha com várias tentativas aleatórias +
 *     busca local (trocas entre times), minimizando:
 *       - diferença de força total entre os times;
 *       - desequilíbrio de posições (defesa / meio / ataque);
 *       - concentração de craques num mesmo time.
 *  4. Entre as soluções quase ótimas, escolhe uma ao acaso — os times saem
 *     equilibrados, mas não se repetem toda semana.
 *
 * Apenas `import type` aqui: o arquivo roda direto no Node (testes) sem build.
 */
import type { Player } from '../entities/player';

export type PosGroup = 'GK' | 'DEF' | 'MID' | 'FWD';
export type DraftMode = 'rachao' | 'bolao';

export interface TeamDraftOptions {
  playersPerTeam: number;
  mode?: DraftMode;
  /** Gerador aleatório [0,1). Injetável para testes determinísticos. */
  rng?: () => number;
  /** Número de tentativas aleatórias (mais = mais equilibrado, mais lento). */
  attempts?: number;
  /** Data de referência para idade (testes). */
  now?: Date;
}

export interface TeamDraftResult {
  /** teams[0] e teams[1] jogam primeiro; o resto é a fila, em ordem. */
  teams: Player[][];
  /** Força total de cada time (mesma ordem de `teams`). */
  strengths: number[];
}

const DEF_POS = new Set(['ZAG', 'ZG', 'ZGD', 'ZGE', 'LD', 'LE']);
const MID_POS = new Set(['VOL', 'MC', 'MD', 'ME', 'MO']);

// ── Posição ─────────────────────────────────────────────────────────────────

export function primaryPosition(p: Player): string {
  return String(p.posicao_principal || p.positions?.[0] || '').toUpperCase();
}

/** Goleiro de verdade: posição principal é G. */
export function isGoalkeeper(p: Player): boolean {
  return primaryPosition(p) === 'G';
}

/** Topa ir pro gol (principal ou secundária). */
export function canPlayGoal(p: Player): boolean {
  return isGoalkeeper(p) || (Array.isArray(p.positions) && p.positions.some(x => String(x).toUpperCase() === 'G'));
}

function groupOf(pos: string): PosGroup | null {
  if (pos === 'G') return 'GK';
  if (DEF_POS.has(pos)) return 'DEF';
  if (MID_POS.has(pos)) return 'MID';
  if (pos) return 'FWD';
  return null;
}

/** Grupo de linha do jogador (ignora G, usa a próxima posição marcada). */
export function fieldGroup(p: Player): Exclude<PosGroup, 'GK'> {
  const all = [p.posicao_principal, ...(p.positions ?? [])]
    .map(x => String(x || '').toUpperCase())
    .filter(Boolean);
  for (const pos of all) {
    const g = groupOf(pos);
    if (g && g !== 'GK') return g;
  }
  return 'MID'; // sem posição definida: meio é o "coringa" mais neutro
}

// ── Força ───────────────────────────────────────────────────────────────────

export function skillOf(p: Player): number {
  const raw = p.skill_level != null ? Number(p.skill_level) : Math.round((Number(p.rating) || 3) * 2);
  if (!Number.isFinite(raw)) return 5;
  return Math.max(1, Math.min(10, raw));
}

function ageOf(birth: string | undefined, now: Date): number | null {
  if (!birth) return null;
  const b = new Date(birth);
  if (Number.isNaN(b.getTime())) return null;
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

/**
 * Força do jogador ≈ 10–110. O nível técnico (1–10) domina (×10);
 * idade e condição física só ajustam até ±10%.
 */
export function playerStrength(p: Player, now: Date = new Date()): number {
  const base = skillOf(p) * 10;
  let mult = 1;

  const age = ageOf(p.birth_date, now);
  if (age != null) {
    if (age >= 18 && age <= 32) mult += 0.04;
    else if (age > 40) mult -= Math.min(0.08, (age - 40) * 0.01);
  }

  const h = Number(p.height);
  const w = Number(p.weight);
  if (h > 0 && w > 0) {
    // aceita altura em metros ou centímetros
    const meters = h > 3 ? h / 100 : h;
    const bmi = w / (meters * meters);
    if (bmi >= 20 && bmi <= 25) mult += 0.04;
    else if (bmi > 28) mult -= Math.min(0.08, (bmi - 28) * 0.015);
  }

  return Math.round(base * Math.max(0.9, Math.min(1.1, mult)) * 10) / 10;
}

// ── Aleatoriedade ──────────────────────────────────────────────────────────

/** PRNG determinístico (mulberry32) para testes. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── Tamanho dos times ───────────────────────────────────────────────────────

/**
 * Rachão: com até 2 times de gente, divide ao meio. Acima disso, times completos
 * e um time parcial (que será completado com quem perder).
 * Bolão: todos jogam, tamanhos iguais (diferença máx. 1).
 */
export function teamSizes(total: number, ppt: number, mode: DraftMode): number[] {
  if (total <= 0) return [];
  const per = Math.max(1, Math.floor(ppt));
  if (total <= per * 2 || total < 4) {
    return [Math.ceil(total / 2), Math.floor(total / 2)].filter(n => n > 0);
  }
  if (mode === 'bolao') {
    const count = Math.max(2, Math.round(total / per));
    const base = Math.floor(total / count);
    const extra = total % count;
    return Array.from({ length: count }, (_, i) => base + (i < extra ? 1 : 0));
  }
  const full = Math.floor(total / per);
  const rest = total % per;
  return [...Array(full).fill(per), ...(rest > 0 ? [rest] : [])];
}

// ── Otimização ──────────────────────────────────────────────────────────────

interface Slot { player: Player; strength: number; group: Exclude<PosGroup, 'GK'>; star: boolean }

const W_POS = 30;   // peso do desequilíbrio de posições
const W_STAR = 40;  // peso da concentração de craques

function cost(teams: Slot[][], gkStrength: number[]): number {
  const n = teams.length;
  const sums = teams.map((t, i) => gkStrength[i] + t.reduce((s, x) => s + x.strength, 0));
  const mean = sums.reduce((a, b) => a + b, 0) / n;
  let c = sums.reduce((acc, s) => acc + (s - mean) ** 2, 0);

  for (const g of ['DEF', 'MID', 'FWD'] as const) {
    const counts = teams.map(t => t.filter(x => x.group === g).length);
    const m = counts.reduce((a, b) => a + b, 0) / n;
    c += W_POS * counts.reduce((acc, k) => acc + (k - m) ** 2, 0);
  }
  const stars = teams.map(t => t.filter(x => x.star).length);
  const ms = stars.reduce((a, b) => a + b, 0) / n;
  c += W_STAR * stars.reduce((acc, k) => acc + (k - ms) ** 2, 0);
  return c;
}

function optimize(
  pool: Slot[],
  capacities: number[],
  gkStrength: number[],
  rng: () => number,
  attempts: number,
): Slot[][] {
  const n = capacities.length;
  if (n === 0) return [];
  const results: { teams: Slot[][]; cost: number }[] = [];

  for (let a = 0; a < attempts; a++) {
    // Guloso com ruído: mais fortes primeiro, cada um pro time mais fraco com vaga.
    const order = shuffle(pool, rng)
      .map(s => ({ s, key: s.strength + rng() * 12 }))
      .sort((x, y) => y.key - x.key)
      .map(x => x.s);
    const teams: Slot[][] = Array.from({ length: n }, () => []);
    const sums = [...gkStrength];
    for (const s of order) {
      let best = -1;
      for (let i = 0; i < n; i++) {
        if (teams[i].length >= capacities[i]) continue;
        if (best === -1) { best = i; continue; }
        const gi = teams[i].filter(x => x.group === s.group).length;
        const gb = teams[best].filter(x => x.group === s.group).length;
        // menor força proporcional à vaga; empate → menos gente da mesma posição
        const fi = sums[i] / Math.max(1, capacities[i]);
        const fb = sums[best] / Math.max(1, capacities[best]);
        if (fi < fb - 1e-9 || (Math.abs(fi - fb) < 1e-9 && gi < gb)) best = i;
      }
      if (best === -1) break;
      teams[best].push(s);
      sums[best] += s.strength;
    }

    // Busca local: aplica a melhor troca enquanto melhorar.
    let current = cost(teams, gkStrength);
    for (let iter = 0; iter < 200; iter++) {
      let bestGain = 1e-6, bi = -1, bj = -1, bx = -1, by = -1;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          for (let x = 0; x < teams[i].length; x++) {
            for (let y = 0; y < teams[j].length; y++) {
              const A = teams[i][x], B = teams[j][y];
              if (A.strength === B.strength && A.group === B.group && A.star === B.star) continue;
              teams[i][x] = B; teams[j][y] = A;
              const c = cost(teams, gkStrength);
              teams[i][x] = A; teams[j][y] = B;
              if (current - c > bestGain) { bestGain = current - c; bi = i; bj = j; bx = x; by = y; }
            }
          }
        }
      }
      if (bi === -1) break;
      [teams[bi][bx], teams[bj][by]] = [teams[bj][by], teams[bi][bx]];
      current -= bestGain;
    }
    results.push({ teams, cost: current });
  }

  results.sort((a, b) => a.cost - b.cost);
  const best = results[0].cost;
  // Tolerância: soluções praticamente tão boas quanto a melhor (≈ 3 pontos de força).
  const tolerance = Math.max(best * 0.05, 10);
  const pickable = results.filter(r => r.cost <= best + tolerance);
  return pickable[Math.floor(rng() * pickable.length)].teams;
}

// ── API principal ──────────────────────────────────────────────────────────

export function draftTeams(players: Player[], options: TeamDraftOptions): TeamDraftResult {
  const rng = options.rng ?? Math.random;
  const now = options.now ?? new Date();
  const mode = options.mode ?? 'rachao';
  const attempts = Math.max(1, options.attempts ?? 40);

  // remove duplicados preservando a ordem de chegada
  const seen = new Set<string>();
  const list = players.filter(p => p && p.id && !seen.has(p.id) && seen.add(p.id));
  const sizes = teamSizes(list.length, options.playersPerTeam, mode);
  if (sizes.length === 0) return { teams: [], strengths: [] };

  const strength = new Map(list.map(p => [p.id, playerStrength(p, now)]));
  const str = (p: Player) => strength.get(p.id) ?? 50;

  // Rachão com time parcial: ele fica fora da otimização (será completado depois).
  const hasPartial = mode === 'rachao' && sizes.length > 2 && sizes[sizes.length - 1] < sizes[0];
  const balancedCount = hasPartial ? sizes.length - 1 : sizes.length;
  const capacities = [...sizes];

  // 1. Goleiros — por ordem de chegada; um por time (os times equilibrados primeiro).
  const keepers = list.filter(isGoalkeeper);
  const gkOf: (Player | null)[] = sizes.map(() => null);
  const extraKeepers: Player[] = [];
  const keepersForBalanced = keepers.slice(0, balancedCount);
  // distribui os melhores goleiros para times diferentes; ordem dos times embaralhada
  const teamOrder = shuffle(Array.from({ length: balancedCount }, (_, i) => i), rng);
  [...keepersForBalanced].sort((a, b) => str(b) - str(a)).forEach((gk, k) => { gkOf[teamOrder[k]] = gk; });
  for (const gk of keepers.slice(balancedCount)) {
    if (hasPartial && !gkOf[sizes.length - 1] && sizes[sizes.length - 1] > 0) gkOf[sizes.length - 1] = gk;
    else extraKeepers.push(gk); // goleiro sobrando joga na linha
  }

  // 2. Linha por ordem de chegada (goleiros extras entram no fim da fila da linha).
  const keeperIds = new Set(gkOf.filter(Boolean).map(p => p!.id));
  let field = list.filter(p => !keeperIds.has(p.id) && !extraKeepers.includes(p));
  field = [...field, ...extraKeepers];

  // Vagas de linha em cada time
  const fieldCap = capacities.map((c, i) => c - (gkOf[i] ? 1 : 0));
  const balancedSlots = fieldCap.slice(0, balancedCount).reduce((a, b) => a + b, 0);

  // Time sem goleiro: tenta um voluntário (G como posição secundária) entre quem joga.
  for (let i = 0; i < balancedCount; i++) {
    if (gkOf[i]) continue;
    const candidates = field.slice(0, balancedSlots).filter(canPlayGoal);
    if (candidates.length === 0) break;
    const vol = candidates.sort((a, b) => str(a) - str(b))[0]; // o mais fraco na linha vai pro gol
    gkOf[i] = vol;
    fieldCap[i] -= 1;
    field = field.filter(p => p.id !== vol.id);
  }

  const playingSlots = fieldCap.slice(0, balancedCount).reduce((a, b) => a + b, 0);
  const playing = field.slice(0, playingSlots);
  const waiting = field.slice(playingSlots);

  // Craques = quartil superior entre quem joga
  const sorted = [...playing].map(str).sort((a, b) => b - a);
  const starCut = sorted.length >= 4 ? sorted[Math.floor(sorted.length / 4) - 1] : Infinity;

  const pool: Slot[] = playing.map(p => ({
    player: p,
    strength: str(p),
    group: fieldGroup(p),
    star: str(p) >= starCut,
  }));
  const gkStrength = gkOf.slice(0, balancedCount).map(g => (g ? str(g) : 0));
  const balanced = optimize(pool, fieldCap.slice(0, balancedCount), gkStrength, rng, attempts);

  const teams: Player[][] = balanced.map((t, i) => [
    ...(gkOf[i] ? [gkOf[i] as Player] : []),
    ...t.map(s => s.player).sort((a, b) => str(b) - str(a)),
  ]);
  if (hasPartial) {
    const last = sizes.length - 1;
    teams.push([...(gkOf[last] ? [gkOf[last] as Player] : []), ...waiting]);
  } else if (waiting.length) {
    // não deveria acontecer; garante que ninguém some
    teams[teams.length - 1].push(...waiting);
  }

  return { teams, strengths: teams.map(t => t.reduce((s, p) => s + str(p), 0)) };
}

/** Média de força de um time (para exibir no placar). */
export function averageStrength(team: Player[], now: Date = new Date()): number {
  return team.length ? team.reduce((s, p) => s + playerStrength(p, now), 0) / team.length : 0;
}

/**
 * Rachão com lista de prioridade: os primeiros `2 × jogadores por time` da lista
 * (as vagas) são sorteados nos 2 times que começam; quem está na espera forma os
 * times da fila, também equilibrados entre si e na ordem da lista.
 */
export function draftWithStarters(players: Player[], options: TeamDraftOptions): TeamDraftResult {
  const per = Math.max(1, Math.floor(options.playersPerTeam));
  const seen = new Set<string>();
  const list = players.filter(p => p && p.id && !seen.has(p.id) && seen.add(p.id));
  if ((options.mode ?? 'rachao') !== 'rachao' || list.length <= per * 2) return draftTeams(list, options);

  const head = draftTeams(list.slice(0, per * 2), { ...options, mode: 'rachao' });
  const tail = draftTeams(list.slice(per * 2), { ...options, mode: 'rachao' });
  // a espera pode ter menos de 2 times de gente: aí vira um time só (será completado)
  const tailTeams = list.length - per * 2 <= per ? [tail.teams.flat()] : tail.teams;
  const teams = [...head.teams, ...tailTeams].filter(t => t.length > 0);
  const now = options.now ?? new Date();
  return { teams, strengths: teams.map(t => t.reduce((s, p) => s + playerStrength(p, now), 0)) };
}
