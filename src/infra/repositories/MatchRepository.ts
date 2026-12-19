import { supabase } from '../supabase/client';
import { Match } from '@/core/entities/match';

export class MatchRepository {
  private table = 'matches';

  async findAllByGroupId(groupId: string): Promise<Match[]> {
    const { data, error } = await supabase
      .from(this.table)
      .select('*')
      .eq('group_id', groupId)
      .order('date', { ascending: false });
    if (error) throw error;
    return data as Match[];
  }

  /**
   * Retorna somente uma partida realmente em andamento.
   *
   * "Agendada" NÃO entra aqui: uma partida agendada/configurada não deve
   * assumir a tela de jogo ao entrar em "Partidas". O organizador precisa
   * escolher modalidade, configurar a partida e confirmar os jogadores antes
   * de ela virar uma sessão ativa.
   *
   * "Pausada" continua sendo retomável porque a partida já foi iniciada.
   */
  async findLiveMatch(groupId: string): Promise<Match | null> {
    const { data, error } = await supabase
      .from(this.table)
      .select('*')
      .eq('group_id', groupId)
      .in('status', ['Em curso', 'Pausada'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return null;
    return data as Match | null;
  }

  async create(match: Omit<Match, 'id' | 'created_at'>): Promise<Match> {
    const { data, error } = await supabase
      .from(this.table)
      .insert([match])
      .select()
      .single();
    if (error) throw error;
    return data as Match;
  }

  async update(id: string, updates: Partial<Match>): Promise<Match> {
    const { data, error } = await supabase
      .from(this.table)
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data as Match;
  }

  // ── MODO DESAFIO ────────────────────────────────────────────────────────

  async createChallenge(match: Omit<Match, 'id' | 'created_at'>): Promise<Match> {
    const token = crypto.randomUUID();
    const { data, error } = await supabase
      .from(this.table)
      .insert([{ ...match, match_type: 'desafio', challenge_token: token, challenge_status: 'pendente' }])
      .select()
      .single();
    if (error) throw error;
    return data as Match;
  }

  async findByToken(token: string): Promise<Match | null> {
    const { data, error } = await supabase
      .from(this.table)
      .select('*')
      .eq('challenge_token', token)
      .maybeSingle();
    if (error) return null;
    return data as Match | null;
  }

  async acceptChallenge(token: string, awayGroupName: string, awayGroupId?: string): Promise<Match | null> {
    const updates: Partial<Match> = {
      challenge_status: 'aceito',
      away_group_name: awayGroupName,
      away_team_name: awayGroupName, // Para exibir no placar/campo
      status: 'Agendada',
    };
    if (awayGroupId) updates.away_group_id = awayGroupId;
    const { data, error } = await supabase
      .from(this.table)
      .update(updates)
      .eq('challenge_token', token)
      .select()
      .single();
    if (error) return null;
    return data as Match;
  }

  async declineChallenge(token: string): Promise<void> {
    await supabase
      .from(this.table)
      .update({ challenge_status: 'recusado' })
      .eq('challenge_token', token);
  }

  // ── REALTIME ─────────────────────────────────────────────────────────────

  subscribeToMatch(matchId: string, onUpdate: (match: Match) => void) {
    return supabase
      .channel(`match:${matchId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: this.table,
        filter: `id=eq.${matchId}`,
      }, (payload) => onUpdate(payload.new as Match))
      .subscribe();
  }

  /** Realtime: novos eventos (gols/assistências/cartões) registrados por qualquer pessoa. */
  subscribeToEvents(matchId: string, onInsert: (event: any) => void) {
    return supabase
      .channel(`events:${matchId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'events',
        filter: `match_id=eq.${matchId}`,
      }, (payload) => onInsert(payload.new))
      .subscribe();
  }

  /** Realtime: INSERT ou UPDATE de qualquer partida do grupo (para outros dispositivos verem a partida criada). */
  subscribeToGroupMatches(groupId: string, callback: (match: any) => void) {
    return supabase
      .channel(`group-matches:${groupId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: this.table,
        filter: `group_id=eq.${groupId}`,
      }, (payload) => callback(payload.new))
      .subscribe();
  }

  /** Realtime: INSERT em match_presence (para outros dispositivos reconstruírem os times após o sorteio). */
  subscribeToPresence(matchId: string, callback: () => void) {
    return supabase
      .channel(`presence-changes:${matchId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'match_presence',
        filter: `match_id=eq.${matchId}`,
      }, callback)
      .subscribe();
  }

  // ── EVENTS ───────────────────────────────────────────────────────────────

  async getEvents(matchId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('events')
      .select('*, player:players(name)')
      .eq('match_id', matchId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  }

  async addEvent(event: any): Promise<any> {
    const { data, error } = await supabase
      .from('events')
      .insert([event])
      .select('*, player:players(name)')
      .single();
    if (error) throw error;
    return data;
  }

  // ── COMMENTS (chat ao vivo da súmula) ─────────────────────────────────────

  async getComments(matchId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('match_comments')
      .select('*')
      .eq('match_id', matchId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  }

  async addComment(comment: { match_id: string; author_name: string; message: string }): Promise<any> {
    const { data, error } = await supabase
      .from('match_comments')
      .insert([comment])
      .select('*')
      .single();
    if (error) throw error;
    return data;
  }

  /** Realtime: novos comentários da partida. */
  subscribeToComments(matchId: string, onInsert: (comment: any) => void) {
    return supabase
      .channel(`comments:${matchId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'match_comments',
        filter: `match_id=eq.${matchId}`,
      }, (payload) => onInsert(payload.new))
      .subscribe();
  }

  // ── PRESENCE ─────────────────────────────────────────────────────────────

  async getPresence(matchId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('match_presence')
      .select('*, player:players(*)')
      .eq('match_id', matchId);
    if (error) throw error;
    return data;
  }

  /** Grava a escalação de uma vez (um único upsert em vez de um por jogador). */
  async savePresenceBatch(matchId: string, playerTeams: { player_id: string; team: string }[]): Promise<void> {
    if (playerTeams.length === 0) return;
    const unique = new Map(playerTeams.map(item => [item.player_id, item]));
    const rows = [...unique.values()].map(item => ({
      match_id: matchId,
      player_id: item.player_id,
      team: item.team,
      status: 'Confirmado',
    }));
    const { error } = await supabase
      .from('match_presence')
      .upsert(rows, { onConflict: 'match_id,player_id' });
    if (error) {
      // Fallback: alguns bancos antigos não têm a constraint única — grava um a um.
      console.warn('[savePresenceBatch] upsert em lote falhou, tentando individual:', error.message);
      for (const row of rows) {
        const { error: e } = await supabase.from('match_presence').upsert(row, { onConflict: 'match_id,player_id' });
        if (e) console.error('[savePresenceBatch]', row.player_id, e.message);
      }
    }
  }

  async setPlayerPresence(matchId: string, playerId: string, confirmed: boolean): Promise<void> {
    if (confirmed) {
      // marca a chegada; se já estava confirmado, mantém o horário original
      await supabase.from('match_presence').upsert(
        { match_id: matchId, player_id: playerId, status: 'Confirmado', confirmed_at: new Date().toISOString() },
        { onConflict: 'match_id,player_id', ignoreDuplicates: true },
      );
    } else {
      await supabase
        .from('match_presence')
        .delete()
        .eq('match_id', matchId)
        .eq('player_id', playerId);
    }
  }
}
