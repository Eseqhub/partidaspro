'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBell } from '@fortawesome/free-solid-svg-icons';
import { supabase } from '@/infra/supabase/client';
import { getMyNotifications, type ClubNotification } from '@/infra/actions/presenceActions';

const SEEN_KEY = 'pp_notif_seen';

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};

/** Sininho: avisos dos clubes (confirmações, vagas lotadas, partidas novas), ao vivo. */
export function NotificationBell() {
  const [items, setItems] = useState<ClubNotification[]>([]);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<number>(0);
  const [toast, setToast] = useState<ClubNotification | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const r = await getMyNotifications(session.access_token);
    setItems(r.items);
    setGroupIds(r.groupIds);
  }, []);

  useEffect(() => {
    try { setSeen(Number(localStorage.getItem(SEEN_KEY) || 0)); } catch { /* ignore */ }
    load();
  }, [load]);

  // novos avisos ao vivo
  useEffect(() => {
    if (!groupIds.length) return;
    const ch = supabase
      .channel('club-notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `group_id=in.(${groupIds.join(',')})` },
        payload => {
          const n = payload.new as ClubNotification;
          setItems(prev => [n, ...prev.filter(x => x.id !== n.id)].slice(0, 30));
          setToast(n);
          setTimeout(() => setToast(t => (t?.id === n.id ? null : t)), 5000);
        })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [groupIds]);

  // fecha ao clicar fora
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  const unread = items.filter(i => new Date(i.created_at).getTime() > seen).length;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      const now = Date.now();
      setSeen(now);
      try { localStorage.setItem(SEEN_KEY, String(now)); } catch { /* ignore */ }
    }
  };

  return (
    <div className="relative" ref={boxRef}>
      <button onClick={toggle} aria-label={unread ? `${unread} avisos novos` : 'Avisos'}
        className="relative flex items-center justify-center w-10 h-10 border border-white/10 bg-white/5 text-white/60 hover:text-primary hover:border-primary/40 transition-all">
        <FontAwesomeIcon icon={faBell} />
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-primary text-black text-[10px] font-black flex items-center justify-center tabular-nums">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[min(92vw,360px)] bg-[#0b0b0b] border border-white/10 shadow-2xl z-50">
          <p className="px-4 py-3 text-[10px] font-black uppercase tracking-[0.3em] text-white/40 border-b border-white/10">Avisos</p>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-white/40">Nenhum aviso ainda. Quando alguém confirmar presença, aparece aqui.</p>
          ) : (
            <ul className="max-h-[60vh] overflow-y-auto">
              {items.map(n => {
                const body = (
                  <>
                    <p className="text-[13px] font-bold text-white leading-snug">{n.title}</p>
                    {n.body && <p className="text-[11px] text-white/50 mt-0.5 leading-snug">{n.body}</p>}
                    <p className="text-[9px] font-black uppercase tracking-widest text-white/30 mt-1">{ago(n.created_at)}</p>
                  </>
                );
                return (
                  <li key={n.id} className="border-b border-white/5">
                    {n.url ? <Link href={n.url} onClick={() => setOpen(false)} className="block px-4 py-3 hover:bg-white/5">{body}</Link>
                      : <div className="px-4 py-3">{body}</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {toast && !open && (
        <div role="status" className="fixed bottom-5 right-5 z-[60] max-w-sm bg-[#0b0b0b] border-l-4 border-primary border-y border-r border-white/10 px-4 py-3 shadow-2xl">
          <p className="text-[13px] font-bold text-white">{toast.title}</p>
          {toast.body && <p className="text-[11px] text-white/55 mt-0.5">{toast.body}</p>}
        </div>
      )}
    </div>
  );
}
