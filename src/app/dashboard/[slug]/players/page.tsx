'use client';
export const dynamic = 'force-dynamic';

import { primaryPosition } from '@/core/services/teamDraft';
import { normalizeMemberType, type MemberType } from '@/core/services/presenceQueue';
import { accessFor } from '@/core/services/clubAccess';
import { supabase } from '@/infra/supabase/client';
import React, { useState, useEffect } from 'react';
import { PlayerCard } from '@/presentation/components/dashboard/PlayerCard';
import { Player } from '@/core/entities/player';
import { Button } from '@/presentation/components/ui/Button';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { 
  faPlus, 
  faMagnifyingGlass, 
  faFilter,
  faAddressCard,
  faRotateRight
} from '@fortawesome/free-solid-svg-icons';
import { GlassCard } from '@/presentation/components/ui/GlassCard';
import { AddPlayerModal } from '@/presentation/components/dashboard/AddPlayerModal';
import { EditPlayerModal } from '@/presentation/components/dashboard/EditPlayerModal';
import { PlayerRepository } from '@/infra/repositories/PlayerRepository';

import { GroupRepository } from '@/infra/repositories/GroupRepository';
import { useParams, useRouter } from 'next/navigation';

export default function PlayersPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params.slug as string;

  const [players, setPlayers] = useState<Player[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<'owner' | 'editor' | 'viewer'>('viewer');
  const [showFilters, setShowFilters] = useState(false);
  const [lineFilter, setLineFilter] = useState<'todas' | 'Goleiro' | 'Defesa' | 'Meio' | 'Ataque'>('todas');
  const [typeFilter, setTypeFilter] = useState<'todos' | MemberType>('todos');
  const [statusFilter, setStatusFilter] = useState<'ativos' | 'inativos' | 'todos'>('ativos');
  
  const playerRepo = new PlayerRepository();
  const groupRepo = new GroupRepository();

  const fetchPlayers = async (id: string) => {
    setLoading(true);
    try {
      const data = await playerRepo.findAllByGroupId(id);
      // Ocultar inativos/deletados aqui se preferir. Filtrando os que tem status Inativo
      setPlayers(data.filter(p => p.status !== 'Inativo'));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    async function init() {
        const group = await groupRepo.findBySlug(slug);
        if (group) {
            setGroupId(group.id);
            fetchPlayers(group.id);
            // Só dono, organizador e auxiliar editam o elenco
            const { data: { user } } = await supabase.auth.getUser();
            const role = await groupRepo.getMyRole(group.id, group.owner_id, user ?? null).catch(() => null);
            const acc = accessFor(role);
            setUserRole(acc.isAdmin ? 'owner' : acc.canManageRoster ? 'editor' : 'viewer');
        } else {
            router.push('/dashboard');
        }
    }
    init();
  }, [slug]);

  const handleCreatePlayer = async (newPlayerData: Omit<Player, 'id' | 'created_at'>) => {
    try {
      await playerRepo.create(newPlayerData);
      if (groupId) await fetchPlayers(groupId);
      setIsModalOpen(false);
    } catch (err) {
      alert('Erro ao criar jogador. Tente novamente.');
      console.error(err);
    }
  };

  const handleUpdatePlayer = async (id: string, updates: Partial<Player>) => {
    try {
      await playerRepo.update(id, updates);
      if (groupId) await fetchPlayers(groupId);
    } catch (err) {
      alert('Erro ao atualizar jogador.');
      console.error(err);
    }
  };

  const handleDeletePlayer = async (id: string) => {
    try {
      // Regra: Soft Delete -> Status: Inativo
      await playerRepo.update(id, { status: 'Inativo' });
      if (groupId) await fetchPlayers(groupId);
    } catch (err) {
      console.error(err);
    }
  };

  const handlePlayerClick = (player: Player) => {
    setEditingPlayer(player);
    setIsEditModalOpen(true);
  };

  const canEdit = userRole !== 'viewer';
  const LINES: Record<string, string[]> = {
    Goleiro: ['G'], Defesa: ['LD', 'LE', 'ZGD', 'ZGE', 'ZAG'],
    Meio: ['VOL', 'MC', 'MD', 'ME', 'MO'], Ataque: ['PE', 'PD', 'SA', 'CA'],
  };
  const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const filteredPlayers = players.filter(p => {
    if (search && !norm(`${p.name} ${p.full_name ?? ''}`).includes(norm(search))) return false;
    if (statusFilter !== 'todos' && (statusFilter === 'ativos') !== (p.status !== 'Inativo')) return false;
    if (lineFilter !== 'todas' && !LINES[lineFilter].includes(primaryPosition(p))) return false;
    if (typeFilter !== 'todos' && normalizeMemberType(p.member_type, p.is_mensalista) !== typeFilter) return false;
    return true;
  });
  const activeFilters = [lineFilter !== 'todas', typeFilter !== 'todos', statusFilter !== 'ativos'].filter(Boolean).length;
  const clearFilters = () => { setLineFilter('todas'); setTypeFilter('todos'); setStatusFilter('ativos'); setSearch(''); };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12 pb-24">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 border-b border-white/5 pb-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <FontAwesomeIcon icon={faAddressCard} className="text-primary text-[10px]" />
            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-white/40">Elenco do clube</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-black text-white tracking-tighter uppercase leading-none">
            ATLETAS <span className="text-white/40 text-2xl md:text-3xl ml-2 tracking-normal tabular-nums">{filteredPlayers.length}{filteredPlayers.length !== players.length ? `/${players.length}` : ''}</span>
          </h1>
        </div>
        <div className="flex gap-3">
            <Button 
                onClick={() => groupId && fetchPlayers(groupId)}
                className="font-black uppercase tracking-widest text-[10px] py-4 px-6 bg-white/5 text-white/40 hover:text-white transition-all border-none"
            >
                <FontAwesomeIcon icon={faRotateRight} className={loading ? 'animate-spin' : ''} />
            </Button>
            {canEdit && (
            <Button 
                onClick={() => setIsModalOpen(true)}
                className="font-black uppercase tracking-widest text-[10px] py-4 px-8 bg-primary text-black hover:bg-primary/80 transition-all gap-3 border-none"
            >
                <FontAwesomeIcon icon={faPlus} /> REGISTRAR NOVO
            </Button>
            )}
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-4 mb-10">
        <div className="relative flex-1 group">
          <div className="absolute left-4 top-1/2 -translate-y-1/2 text-primary/40 group-focus-within:text-primary transition-colors">
            <FontAwesomeIcon icon={faMagnifyingGlass} size="sm" />
          </div>
          <input 
            type="text" 
            placeholder="Buscar atleta pelo nome"
            aria-label="Buscar atleta"
            className="w-full bg-black/40 border border-white/10 py-4 pl-12 pr-4 text-sm font-bold text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all placeholder:text-white/30"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          onClick={() => setShowFilters(v => !v)} aria-expanded={showFilters}
          className={`flex items-center justify-center gap-3 px-8 py-4 border transition-all font-black uppercase text-[10px] tracking-widest ${showFilters || activeFilters ? 'bg-white/10 border-white/30 text-white' : 'bg-white/5 border-white/10 text-white/60 hover:text-white hover:border-white/20'}`}
        >
          <FontAwesomeIcon icon={faFilter} className="text-xs" /> Filtros{activeFilters ? ` (${activeFilters})` : ''}
        </button>
      </div>

      {showFilters && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10 border border-white/10 p-4">
          {([
            ['Linha', lineFilter, setLineFilter, [['todas', 'Todas'], ['Goleiro', 'Goleiro'], ['Defesa', 'Defesa'], ['Meio', 'Meio-campo'], ['Ataque', 'Ataque']]],
            ['Tipo de jogador', typeFilter, setTypeFilter, [['todos', 'Todos'], ['associado', 'Associado'], ['pagante', 'Pagante por jogo'], ['convidado', 'Convidado']]],
            ['Situação', statusFilter, setStatusFilter, [['ativos', 'Ativos'], ['inativos', 'Inativos'], ['todos', 'Todos']]],
          ] as [string, string, (v: any) => void, [string, string][]][]).map(([label, value, set, opts]) => (
            <label key={label} className="flex flex-col gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/50">{label}</span>
              <select value={value} onChange={e => set(e.target.value)} className="bg-black/40 border border-white/10 px-3 py-3 text-sm text-white outline-none focus:border-primary" style={{ colorScheme: 'dark' }}>
                {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          ))}
          {(activeFilters > 0 || search) && (
            <button onClick={clearFilters} className="sm:col-span-3 justify-self-start text-[11px] font-black uppercase tracking-widest text-white/60 hover:text-white underline underline-offset-4">Limpar filtros</button>
          )}
        </div>
      )}

      {loading ? (
        <div className="py-24 text-center">
            <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin mx-auto mb-4" />
            <p className="text-[10px] uppercase font-black tracking-widest text-white/40">Carregando elenco…</p>
        </div>
      ) : (
        <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredPlayers.map(player => (
                <PlayerCard 
                  key={player.id} 
                  player={player} 
 onClick={() => canEdit && handlePlayerClick(player)} 
                />
                ))}
            </div>

            {filteredPlayers.length === 0 && (
                <GlassCard className="py-24 text-center border-dashed border-white/10">
                    <FontAwesomeIcon icon={faAddressCard} className="mx-auto mb-6 text-white/5 text-5xl" />
                    <p className="text-sm text-white/50">{players.length === 0 ? 'Nenhum atleta no elenco ainda.' : 'Nenhum atleta com esses filtros.'}</p>
                    {players.length > 0 && <button onClick={clearFilters} className="mt-4 text-[11px] font-black uppercase tracking-widest text-white/70 underline underline-offset-4">Limpar filtros</button>}
                </GlassCard>
            )}
        </>
      )}

 {/* Botão flutuante no celular */}
      {canEdit && <button 
        onClick={() => setIsModalOpen(true)}
        className="fixed bottom-24 right-6 w-16 h-16 bg-primary text-black shadow-[0_0_20px_rgba(204,255,0,0.3)] flex items-center justify-center hover:scale-110 active:scale-95 transition-all md:hidden z-40"
      >
        <FontAwesomeIcon icon={faPlus} className="text-xl" />
      </button>}

      <AddPlayerModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        onSave={handleCreatePlayer}
        groupId={groupId || ''}
      />

      <EditPlayerModal
        isOpen={isEditModalOpen}
        onClose={() => { setIsEditModalOpen(false); setEditingPlayer(null); }}
        onSave={handleUpdatePlayer}
        onDelete={handleDeletePlayer}
        player={editingPlayer}
      />
    </div>
  );
}
