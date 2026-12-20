// Funções do clube e o que cada uma pode fazer.
// "owner" é o dono (groups.owner_id); as demais ficam em group_roles.role.

export type ClubRole = 'owner' | 'admin' | 'editor' | 'financeiro' | 'apontador';

export const ROLE_INFO: Record<ClubRole, { label: string; short: string; description: string }> = {
  owner:      { label: 'Dono',        short: 'Dono',   description: 'Controle total, inclusive passar o clube para outra pessoa.' },
  admin:      { label: 'Organizador', short: 'Org.',   description: 'Tudo que o dono faz: partidas, elenco, finanças, configurações e equipe.' },
  editor:     { label: 'Auxiliar',    short: 'Aux.',   description: 'Cria partidas, faz a chamada, sorteia, marca gols e cuida do elenco.' },
  financeiro: { label: 'Tesoureiro',  short: 'Tes.',   description: 'Lança entradas e saídas, controla mensalidades e gera o Pix.' },
  apontador:  { label: 'Apontador',   short: 'Apont.', description: 'Registra gols, assistências e cartões das partidas.' },
};

/** Funções que o dono/organizador pode atribuir (o dono é passado por transferência). */
export const ASSIGNABLE_ROLES: Exclude<ClubRole, 'owner'>[] = ['admin', 'editor', 'financeiro', 'apontador'];

export interface ClubAccess {
  role: ClubRole | null;
  /** Dono ou organizador: configurações, equipe, tudo. */
  isAdmin: boolean;
  /** Partidas, chamada, sorteio, elenco. */
  canManageMatches: boolean;
  /** Registrar gols/assistências/cartões. */
  canScore: boolean;
  /** Lançamentos financeiros, mensalidades, Pix. */
  canManageFinance: boolean;
  /** Editar atletas do elenco. */
  canManageRoster: boolean;
}

export function normalizeRole(r: string | null | undefined): ClubRole | null {
  if (!r) return null;
  return (['owner', 'admin', 'editor', 'financeiro', 'apontador'] as const).includes(r as ClubRole)
    ? (r as ClubRole)
    : 'editor'; // valores antigos desconhecidos contam como auxiliar
}

export function accessFor(role: ClubRole | null): ClubAccess {
  const isAdmin = role === 'owner' || role === 'admin';
  const manager = isAdmin || role === 'editor';
  return {
    role,
    isAdmin,
    canManageMatches: manager,
    canScore: manager || role === 'apontador',
    canManageFinance: isAdmin || role === 'financeiro',
    canManageRoster: manager,
  };
}
