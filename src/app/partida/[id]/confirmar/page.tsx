'use client';
import { PushPrompt } from '@/presentation/components/ui/PushPrompt';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/infra/supabase/client';
import {
  getMyPresence, setMyPresence, getPresenceList, onboardAndConfirm, type MyPresence,
} from '@/infra/actions/presenceActions';
import { MEMBER_TYPES, type MemberType } from '@/core/services/presenceQueue';
import { LogoMark } from '@/presentation/components/ui/Logo';
import { MemberTypeBadge as TypeBadge } from '@/presentation/components/ui/MemberTypeBadge';

const POSITIONS = ['G', 'ZAG', 'LD', 'LE', 'VOL', 'MC', 'MO', 'PE', 'PD', 'SA', 'CA'];
const PHONE_KEY = 'pp_phone';

type ListData = Awaited<ReturnType<typeof getPresenceList>>;
type Mode = 'loading' | 'error' | 'ask' | 'me' | 'register';

const fmtWhen = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const day = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
  const h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${h}`;
};

const label = 'block text-[10px] font-black uppercase tracking-[0.2em] text-white/50 mb-1.5';
const input = 'w-full bg-black/50 border border-white/15 px-3 py-3 text-white text-sm font-bold outline-none focus:border-primary transition-colors';
const btnPrimary = 'w-full py-4 bg-primary text-black font-black uppercase text-xs tracking-widest disabled:opacity-50 hover:brightness-110 transition';
const btnGhost = 'w-full py-3 border border-white/15 text-white/70 font-black uppercase text-[11px] tracking-widest hover:border-white/40 hover:text-white transition disabled:opacity-50';

export default function ConfirmarPresencaPage() {
  const matchId = useParams().id as string;

  const [mode, setMode] = useState<Mode>('loading');
  const [match, setMatch] = useState<any>(null);
  const [list, setList] = useState<ListData | null>(null);
  const [me, setMe] = useState<MyPresence | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  // cadastro
  const [name, setName] = useState('');
  const [pos, setPos] = useState('SA');
  const [skill, setSkill] = useState(5);

  const refreshList = useCallback(async () => {
    try { setList(await getPresenceList(matchId)); } catch { /* ignore */ }
  }, [matchId]);

  const who = useCallback(() => (token ? { accessToken: token } : { phone }), [token, phone]);

  useEffect(() => {
    (async () => {
      const { data: m } = await supabase.from('matches').select('*, group:groups!matches_group_id_fkey(name, logo_url, slug)').eq('id', matchId).maybeSingle();
      if (!m) { setMode('error'); return; }
      setMatch(m);
      await refreshList();

      const { data: { session } } = await supabase.auth.getSession();
      const savedPhone = (() => { try { return localStorage.getItem(PHONE_KEY) || ''; } catch { return ''; } })();
      setPhone(savedPhone);

      if (session?.access_token) {
        setToken(session.access_token);
        setUserEmail(session.user.email ?? null);
        const r = await getMyPresence(matchId, { accessToken: session.access_token });
        if (r.ok) { setMe(r); setMode('me'); return; }
        setMode('register');
        return;
      }
      if (savedPhone) {
        const r = await getMyPresence(matchId, { phone: savedPhone });
        if (r.ok) { setMe(r); setMode('me'); return; }
      }
      setMode('ask');
    })();
  }, [matchId, refreshList]);

  // lista ao vivo
  useEffect(() => {
    const ch = supabase
      .channel(`presence-${matchId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_presence', filter: `match_id=eq.${matchId}` }, () => refreshList())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `match_id=eq.${matchId}` }, () => refreshList())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [matchId, refreshList]);

  const findByPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    const r = await getMyPresence(matchId, { phone });
    setBusy(false);
    if (r.ok) {
      try { localStorage.setItem(PHONE_KEY, phone); } catch { /* ignore */ }
      setMe(r); setMode('me');
    } else if (r.needsRegister) {
      setMsg('Não achamos esse telefone no clube. Confira o número ou faça seu cadastro abaixo.');
    } else setMsg(r.error ?? 'Erro.');
  };

  const toggle = async (confirm: boolean) => {
    setBusy(true); setMsg('');
    const r = await setMyPresence(matchId, me?.playerId && !token && !phone ? { playerId: me.playerId } : who(), confirm);
    setBusy(false);
    if (r.ok) { setMe(r); refreshList(); } else setMsg(r.error ?? 'Não foi possível.');
  };

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!match) return;
    setBusy(true); setMsg('');
    const res = await onboardAndConfirm(matchId, match.group_id, {
      name, posicao_principal: pos, skill_level: skill, email: userEmail ?? undefined, phone: phone || undefined,
    });
    if (!res.success || !res.playerId) { setBusy(false); setMsg(res.error ?? 'Erro ao cadastrar.'); return; }
    try { if (phone) localStorage.setItem(PHONE_KEY, phone); } catch { /* ignore */ }
    const r = await setMyPresence(matchId, { playerId: res.playerId }, true);
    setBusy(false);
    setMe(r.ok ? r : { ok: true, playerId: res.playerId, playerName: name, state: 'in' });
    setMode('me');
    refreshList();
  };

  if (mode === 'loading') return (
    <Shell><p className="text-primary text-xs font-black uppercase tracking-[0.3em] animate-pulse text-center py-16">Carregando partida…</p></Shell>
  );
  if (mode === 'error') return (
    <Shell>
      <h1 className="text-white font-black uppercase text-xl mb-2">Partida não encontrada</h1>
      <p className="text-white/50 text-sm">O link pode estar errado ou a partida foi apagada.</p>
    </Shell>
  );

  const closed = match?.status && match.status !== 'Agendada';
  const filled = Math.min(list?.items.length ?? 0, list?.slots ?? 0);
  const deadlineTxt = list?.deadline ? new Date(list.deadline).toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : null;

  return (
    <Shell>
      {/* Cabeçalho da partida */}
      <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40">{match?.group?.name}</p>
      <h1 className="text-white font-black uppercase text-2xl leading-tight mt-1">{fmtWhen(list?.start ?? null) || 'Próxima partida'}</h1>
      <p className="text-white/60 text-sm mt-1">{[match?.modality || match?.game_mode, match?.location].filter(Boolean).join(' · ')}</p>

      <div className="mt-5 flex items-end justify-between border-y border-white/10 py-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">Vagas</p>
          <p className="text-white font-black text-3xl tabular-nums">{filled}<span className="text-white/30">/{list?.slots ?? '–'}</span></p>
        </div>
        {(list?.waiting.length ?? 0) > 0 && (
          <p className="text-right text-xs font-bold text-white/50">{list!.waiting.length} na espera</p>
        )}
      </div>

      {/* Situação / ação */}
      <section className="mt-5">
        {closed && <p className="text-sm font-bold text-white/60 mb-3">As confirmações desta partida já fecharam.</p>}

        {mode === 'me' && me && (
          <div>
            <p className="text-white text-lg font-black">{me.playerName}</p>
            <p className="text-[11px] font-black uppercase tracking-widest text-white/40 mb-4">
              {MEMBER_TYPES[(me.memberType as MemberType) ?? 'pagante']?.label}
            </p>
            {me.state === 'in' && <Status tone="ok">Você está na vaga {me.position} de {me.slots}</Status>}
            {me.state === 'waiting' && <Status tone="wait">Lista de espera · {me.position}º da fila. Você joga na fila do rachão e sobe se alguém desistir.</Status>}
            {me.state === 'out' && <Status tone="off">Você ainda não confirmou.</Status>}

            {!closed && (me.state === 'out'
              ? <button className={btnPrimary} disabled={busy} onClick={() => toggle(true)}>{busy ? 'Confirmando…' : 'Confirmar presença'}</button>
              : <button className={btnGhost} disabled={busy} onClick={() => toggle(false)}>{busy ? 'Saindo…' : 'Não vou mais (desconfirmar)'}</button>)}

            {match?.group_id && (
              <div className="mt-6 pt-5 border-t border-white/10">
                <p className="text-xs text-white/50 mb-3">Receba no celular quando abrir partida, lotar as vagas ou alguém desistir.</p>
                <PushPrompt groupIds={[match.group_id]} />
              </div>
            )}
          </div>
        )}

        {mode === 'ask' && !closed && (
          <div className="space-y-5">
            <form onSubmit={findByPhone} className="space-y-3">
              <label className={label}>Já jogo nesse clube: meu telefone</label>
              <input className={input} inputMode="tel" placeholder="(66) 99999-9999" value={phone} onChange={e => setPhone(e.target.value)} />
              <button className={btnPrimary} disabled={busy || phone.replace(/\D/g, '').length < 8}>{busy ? 'Procurando…' : 'Continuar'}</button>
            </form>
            <Link href={`/login?next=${encodeURIComponent(`/partida/${matchId}/confirmar`)}`} className={`${btnGhost} block text-center`}>
              Entrar com minha conta
            </Link>
            <button className="w-full text-[11px] font-black uppercase tracking-widest text-primary/80 hover:text-primary" onClick={() => setMode('register')}>
              Primeira vez no clube? Cadastre-se
            </button>
          </div>
        )}

        {mode === 'register' && !closed && (
          <form onSubmit={register} className="space-y-4">
            <p className="text-sm text-white/70">
              {userEmail ? `Sua conta (${userEmail}) ainda não está no elenco do clube. ` : ''}Preencha para entrar na lista. Você entra como <b>convidado</b>; o organizador pode mudar depois.
            </p>
            <div><label className={label}>Nome</label><input className={input} required value={name} onChange={e => setName(e.target.value)} placeholder="Como te chamam no jogo" /></div>
            <div><label className={label}>Telefone</label><input className={input} inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="(66) 99999-9999" /></div>
            <div>
              <label className={label}>Posição</label>
              <select className={input} value={pos} onChange={e => setPos(e.target.value)} style={{ colorScheme: 'dark' }}>
                {POSITIONS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label className={label}>Nível (1 a 10): {skill}</label>
              <input type="range" min={1} max={10} value={skill} onChange={e => setSkill(+e.target.value)} className="w-full accent-[var(--primary)]" />
            </div>
            <button className={btnPrimary} disabled={busy || !name.trim()}>{busy ? 'Enviando…' : 'Cadastrar e confirmar'}</button>
            {!userEmail && <button type="button" className={btnGhost} onClick={() => setMode('ask')}>Voltar</button>}
          </form>
        )}

        {msg && <p className="mt-3 text-sm font-bold text-red-400">{msg}</p>}
      </section>

      {/* Lista ao vivo */}
      {list && list.items.length > 0 && (
        <section className="mt-8">
          <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/40 mb-2">Quem confirmou</h2>
          <ol className="border-t border-white/10">
            {list.items.map((it, i) => (
              <React.Fragment key={it.playerId}>
                {i === list.slots && (
                  <li className="py-2 text-[10px] font-black uppercase tracking-[0.3em] text-white/40 border-b border-white/10">Lista de espera</li>
                )}
                <li className={`flex items-center gap-3 py-2 border-b border-white/5 ${it.playerId === me?.playerId ? 'bg-primary/10' : ''}`}>
                  <span className="w-6 text-right text-xs font-black tabular-nums text-white/40">{it.position}</span>
                  <span className={`flex-1 text-sm font-bold ${it.inSlot ? 'text-white' : 'text-white/50'}`}>{list.names[it.playerId]}</span>
                  <TypeBadge t={it.type} />
                </li>
              </React.Fragment>
            ))}
          </ol>
          <p className="mt-3 text-[11px] text-white/40 leading-relaxed">
            Associados têm prioridade{deadlineTxt ? ` até ${deadlineTxt}` : ''}; depois vale a ordem de chegada. Quem está na espera joga na fila do rachão.
          </p>
        </section>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-[#080808] flex justify-center px-4 py-8">
      <div className="w-full max-w-md">
        <Link href="/" className="inline-flex items-center gap-2 mb-6" aria-label="Partidas Pro">
          <LogoMark size={28} />
          <span className="text-white font-black uppercase tracking-tight text-sm">Partidas Pro</span>
        </Link>
        <div className="border border-white/10 bg-white/[0.02] p-6">{children}</div>
      </div>
    </main>
  );
}

function Status({ tone, children }: { tone: 'ok' | 'wait' | 'off'; children: React.ReactNode }) {
  const cls = tone === 'ok' ? 'border-primary text-primary' : tone === 'wait' ? 'border-amber-400 text-amber-300' : 'border-white/20 text-white/60';
  return <p className={`border-l-4 ${cls} pl-3 py-1 text-sm font-bold mb-4`}>{children}</p>;
}
