import React, { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faFutbol } from '@fortawesome/free-solid-svg-icons';
import { GlassCard } from '@/presentation/components/ui/GlassCard';
import { supabase } from '@/infra/supabase/client';
import { matchStart } from '@/core/services/presenceQueue';

interface Props {
  userRole: string;
  onCreateMatch: () => void;
  groupId?: string | null;
  slug?: string;
}

interface OpenMatch { id: string; start: Date | null; location: string | null; slots: number; confirmed: number }

export function MatchIdleState({ userRole, onCreateMatch, groupId, slug }: Props) {
  const [open, setOpen] = useState<OpenMatch[]>([]);

  // partidas agendadas, abertas para confirmação
  useEffect(() => {
    if (!groupId) return;
    (async () => {
      const { data } = await supabase
        .from('matches')
        .select('id, date, start_time, location, max_players, field_type, match_presence(status)')
        .eq('group_id', groupId).eq('status', 'Agendada')
        .order('date', { ascending: true }).limit(10);
      const cutoff = Date.now() - 6 * 3600_000;
      setOpen((data ?? []).map((m: any) => ({
        id: m.id,
        start: matchStart(m.date, m.start_time),
        location: m.location,
        slots: m.max_players || 14,
        confirmed: (m.match_presence ?? []).filter((p: any) => !p.status || p.status === 'Confirmado').length,
      })).filter(m => !m.start || m.start.getTime() > cutoff));
    })();
  }, [groupId]);

  return (
    <div className="py-16 space-y-8">
      {open.length > 0 && (
        <section className="max-w-xl mx-auto">
          <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/50 mb-2">Partidas abertas para confirmação</h3>
          <ul className="border-t border-white/10">
            {open.map(m => (
              <li key={m.id} className="flex items-center gap-4 py-3 border-b border-white/10">
                <div className="flex-1 min-w-0">
                  <p className="text-white font-black uppercase">
                    {m.start ? m.start.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Sem data'}
                  </p>
                  {m.location && <p className="text-white/50 text-xs truncate">{m.location}</p>}
                </div>
                <p className="text-white font-black tabular-nums">{Math.min(m.confirmed, m.slots)}<span className="text-white/30">/{m.slots}</span></p>
                <a href={`/dashboard/${slug}/matches?match=${m.id}`}
                  className="px-4 py-2.5 bg-primary text-black text-[10px] font-black uppercase tracking-widest">
                  Abrir chamada
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <GlassCard className="max-w-md mx-auto p-8 border-dashed border-white/20 text-center">
        <FontAwesomeIcon icon={faFutbol} className="text-5xl text-white/10 mb-6" />
        <h3 className="text-xl font-black text-white uppercase italic tracking-tighter mb-2">
          Nenhuma partida rolando
        </h3>
        <p className="text-[10px] uppercase font-black tracking-widest text-white/40 mb-8">
          Crie uma partida: os jogadores confirmam presença pelo app e entram sozinhos na chamada.
        </p>
        {userRole !== 'viewer' && (
          <button
            onClick={onCreateMatch}
            className="px-8 py-4 w-full bg-primary text-black font-black uppercase text-[10px] tracking-widest rounded-xl hover:scale-105 transition-all"
          >
            <FontAwesomeIcon icon={faPlus} className="mr-2" /> CRIAR NOVA PARTIDA
          </button>
        )}
      </GlassCard>
    </div>
  );
}
