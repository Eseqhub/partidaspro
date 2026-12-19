'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/infra/supabase/client';
import { getMyUpcoming, setMyPresence, type UpcomingMatch } from '@/infra/actions/presenceActions';
import { enablePush, getPushPermission, pushSupported } from '@/infra/services/pushClient';

const fmt = (iso: string | null) => {
  if (!iso) return 'Data a definir';
  const d = new Date(iso);
  const day = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
  return `${day} · ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};

/** "Próximos jogos": confirmar presença com 1 toque + ativar avisos no celular. */
export function UpcomingMatches() {
  const [items, setItems] = useState<UpcomingMatch[] | null>(null);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [push, setPush] = useState<string>('default');

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setItems([]); return; }
    setToken(session.access_token);
    const r = await getMyUpcoming(session.access_token);
    setItems(r.upcoming);
    setGroupIds(r.groupIds);
  }, []);

  useEffect(() => { load(); setPush(getPushPermission()); }, [load]);

  const toggle = async (m: UpcomingMatch, confirm: boolean) => {
    if (!token) return;
    setBusy(m.matchId);
    const r = await setMyPresence(m.matchId, { accessToken: token }, confirm);
    setBusy(null);
    if (!r.ok) alert(r.error ?? 'Não foi possível.');
    load();
  };

  const activatePush = async () => {
    let ok = false;
    for (const g of groupIds) ok = (await enablePush(g)).ok || ok;
    setPush(ok ? 'granted' : getPushPermission());
  };

  if (!items || (items.length === 0 && groupIds.length === 0)) return null;

  return (
    <section className="mb-14">
      <div className="flex items-end justify-between gap-4 mb-4">
        <h2 className="text-2xl font-black text-white uppercase tracking-tighter">Próximos jogos</h2>
        {pushSupported() && push !== 'granted' && groupIds.length > 0 && (
          <button onClick={activatePush} className="text-[10px] font-black uppercase tracking-widest text-primary border border-primary/40 px-3 py-2 hover:bg-primary hover:text-black transition">
            {push === 'denied' ? 'Avisos bloqueados no navegador' : 'Ativar avisos no celular'}
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-white/40 text-sm border border-white/10 p-6">Nenhuma partida aberta para confirmação nos seus clubes.</p>
      ) : (
        <ul className="border-t border-white/10">
          {items.map(m => {
            const filled = Math.min(m.confirmed, m.slots);
            return (
              <li key={m.matchId} className="flex flex-col sm:flex-row sm:items-center gap-3 py-4 border-b border-white/10">
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-[0.25em] text-white/40">{m.groupName}</p>
                  <p className="text-white font-black uppercase text-lg leading-tight">{fmt(m.start)}</p>
                  <p className="text-white/50 text-xs truncate">{[m.mode, m.location].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-white font-black text-xl tabular-nums leading-none">{filled}<span className="text-white/30">/{m.slots}</span></p>
                    <p className="text-[9px] font-black uppercase tracking-widest text-white/40">
                      {m.myState === 'in' ? `Vaga ${m.myPosition}` : m.myState === 'waiting' ? `Espera · ${m.myPosition}º` : 'vagas'}
                    </p>
                  </div>
                  {m.myState === 'out' && (
                    <button disabled={busy === m.matchId} onClick={() => toggle(m, true)}
                      className="px-4 py-3 bg-primary text-black text-[10px] font-black uppercase tracking-widest disabled:opacity-50">
                      {busy === m.matchId ? '…' : 'Confirmar'}
                    </button>
                  )}
                  {(m.myState === 'in' || m.myState === 'waiting') && (
                    <button disabled={busy === m.matchId} onClick={() => toggle(m, false)}
                      className="px-4 py-3 border border-white/20 text-white/70 text-[10px] font-black uppercase tracking-widest disabled:opacity-50">
                      {busy === m.matchId ? '…' : 'Desconfirmar'}
                    </button>
                  )}
                  {m.isOrganizer && (
                    <Link href={`/dashboard/${m.groupSlug}/matches?match=${m.matchId}`}
                      className="px-4 py-3 border border-primary/40 text-primary text-[10px] font-black uppercase tracking-widest hover:bg-primary hover:text-black transition">
                      Abrir chamada
                    </Link>
                  )}
                  {m.myState === 'none' && !m.isOrganizer && (
                    <Link href={`/partida/${m.matchId}/confirmar`} className="text-[10px] font-black uppercase tracking-widest text-white/60">Ver</Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
