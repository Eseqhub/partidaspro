export type PlayerPositionV2 = 'G' | 'LD' | 'LE' | 'ZGD' | 'ZGE' | 'ZAG' | 'VOL' | 'MC' | 'MD' | 'ME' | 'MO' | 'PE' | 'PD' | 'SA' | 'CA';
export type PlayerStatus = 'Ativo' | 'Inativo';
export type PlayerRoleType = 'jogador' | 'tecnico' | 'tecnico_jogador';

export interface Player {
  id: string;
  group_id: string;
  name: string;
  full_name?: string;
  nationality?: string;
  birth_date?: string;
  phone?: string;
  email?: string;
  role?: PlayerRoleType; // jogador | tecnico | tecnico_jogador
  preferred_foot?: 'L' | 'R' | 'Ambidestro';
  height?: number;
  weight?: number;
  photo_url?: string;
  rating: number; // 1.0 a 5.0 (legado)
  skill_level?: number;       // 1 a 10 (escala de habilidade para sorteio)
  posicao_principal?: string; // Posição preferida (G, ZAG, VOL, etc.)
  positions: PlayerPositionV2[]; // Array de posições conforme fotos
  status: PlayerStatus;
  is_mensalista: boolean;
  /** associado (prioridade na lista), pagante por jogo ou convidado */
  member_type?: 'associado' | 'pagante' | 'convidado';
  created_at?: string;
}
