'use client';

import React, { useState } from 'react';
import { ASSIGNABLE_ROLES, ROLE_INFO, normalizeRole, type ClubRole } from '@/core/services/clubAccess';

type Assignable = Exclude<ClubRole, 'owner'>;

interface RoleRow { id: string; user_email: string; role: string }
interface Member { id: string; name: string; email: string }

interface Props {
  groupId: string;
  roles: RoleRow[];
  members: Member[];
  isRealOwner: boolean;
  groupRepo: {
    setRole: (g: string, e: string, r: Assignable) => Promise<void>;
    transferOwnership: (g: string, e: string) => Promise<void>;
  };
  onRemove: (id: string) => Promise<void>;
  onResetAccess: (email: string) => Promise<void>;
  resetSent: string | null;
  onChanged: () => void | Promise<void>;
}

const field = 'w-full bg-black/40 border border-white/10 px-3 py-3 text-sm text-white outline-none focus:border-primary/60 transition-colors';
const label = 'block text-[10px] font-black uppercase tracking-[0.2em] text-white/50 mb-2';

export function ClubTeamSection({ groupId, roles, members, isRealOwner, groupRepo, onRemove, onResetAccess, resetSent, onChanged }: Props) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Assignable>('editor');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [transferEmail, setTransferEmail] = useState('');
  const [transferMsg, setTransferMsg] = useState('');

  const nameFor = (e: string) => members.find(m => m.email.toLowerCase() === e.toLowerCase())?.name;

  const add = async (targetEmail = email, targetRole = role) => {
    const e = targetEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) { setError('Digite um e-mail válido.'); return; }
    setBusy(true); setError('');
    try {
      await groupRepo.setRole(groupId, e, targetRole);
      setEmail('');
      await onChanged();
    } catch (err: any) {
      setError(err?.message?.includes('row-level') ? 'Sem permissão para alterar a equipe.' : (err?.message ?? 'Não foi possível salvar.'));
    } finally { setBusy(false); }
  };

  const transfer = async () => {
    const e = transferEmail.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) { setTransferMsg('Digite um e-mail válido.'); return; }
    if (!confirm(`Passar o clube para ${e}? Você continua como organizador, mas só a nova pessoa poderá passar o clube de novo.`)) return;
    setBusy(true); setTransferMsg('');
    try {
      await groupRepo.transferOwnership(groupId, e);
      setTransferMsg('Pronto. O clube agora pertence a essa conta.');
      setTransferEmail('');
      await onChanged();
    } catch (err: any) {
      const m = String(err?.message ?? '');
      setTransferMsg(m.includes('transfer_group_ownership') ? 'Função ainda não ativada no banco. Fale com o suporte.' : m || 'Não foi possível passar o clube.');
    } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-8">
      {/* O que cada função pode */}
      <dl className="grid sm:grid-cols-2 gap-px bg-white/5 border border-white/5">
        {(['owner', ...ASSIGNABLE_ROLES] as ClubRole[]).map(r => (
          <div key={r} className="bg-[#050b14] p-4">
            <dt className="text-xs font-black uppercase tracking-wider text-white">{ROLE_INFO[r].label}</dt>
            <dd className="text-xs text-white/50 mt-1 leading-relaxed">{ROLE_INFO[r].description}</dd>
          </div>
        ))}
      </dl>

      {/* Adicionar */}
      <div>
        <p className={label}>Dar uma função</p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            list="club-members" value={email} onChange={e => setEmail(e.target.value)}
            placeholder="E-mail da conta da pessoa" className={`${field} sm:flex-1`} aria-label="E-mail"
          />
          <datalist id="club-members">
            {members.map(m => <option key={m.id} value={m.email}>{m.name}</option>)}
          </datalist>
          <select value={role} onChange={e => setRole(e.target.value as Assignable)} className={`${field} sm:w-44`} aria-label="Função">
            {ASSIGNABLE_ROLES.map(r => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}
          </select>
          <button
            onClick={() => add()} disabled={busy || !email.trim()}
            className="px-5 py-3 bg-primary text-black text-xs font-black uppercase tracking-widest disabled:opacity-40"
          >Adicionar</button>
        </div>
        <p className="text-[11px] text-white/40 mt-2">A pessoa entra com a conta desse e-mail e já vê o clube com a função escolhida.</p>
        {error && <p className="text-xs text-red-400 mt-2" role="alert">{error}</p>}
      </div>

      {/* Lista */}
      <div>
        <p className={label}>Equipe ({roles.length})</p>
        {roles.length === 0 ? (
          <p className="text-sm text-white/40 border border-white/10 p-4">Só você cuida do clube por enquanto.</p>
        ) : (
          <ul className="border-t border-white/10">
            {roles.map(r => {
              const current = (normalizeRole(r.role) ?? 'editor') as Assignable;
              return (
                <li key={r.id} className="flex flex-col sm:flex-row sm:items-center gap-3 py-3 border-b border-white/10">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-white truncate">{nameFor(r.user_email) ?? r.user_email}</p>
                    {nameFor(r.user_email) && <p className="text-xs text-white/40 truncate">{r.user_email}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={current} disabled={busy}
                      onChange={e => add(r.user_email, e.target.value as Assignable)}
                      className="bg-black/40 border border-white/10 px-2 py-2 text-xs text-white outline-none" aria-label={`Função de ${r.user_email}`}
                    >
                      {ASSIGNABLE_ROLES.map(x => <option key={x} value={x}>{ROLE_INFO[x].label}</option>)}
                    </select>
                    <button onClick={() => onResetAccess(r.user_email)} className="px-2 py-2 text-[10px] font-black uppercase tracking-wider text-white/50 hover:text-white border border-white/10">
                      {resetSent === r.user_email ? 'Enviado' : 'Nova senha'}
                    </button>
                    <button
                      onClick={async () => { if (confirm(`Tirar ${r.user_email} da equipe?`)) { await onRemove(r.id); await onChanged(); } }}
                      className="px-2 py-2 text-[10px] font-black uppercase tracking-wider text-red-400/80 hover:text-red-400 border border-red-500/20"
                    >Tirar</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Passar o clube */}
      {isRealOwner && (
        <div className="border border-amber-500/20 p-4">
          <p className={label}>Passar o clube para outra pessoa</p>
          <p className="text-xs text-white/50 mb-3 leading-relaxed">A nova pessoa vira dona; você continua como organizador. Ela precisa já ter conta no Partidas Pro.</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={transferEmail} onChange={e => setTransferEmail(e.target.value)} placeholder="E-mail do novo dono" className={`${field} sm:flex-1`} aria-label="E-mail do novo dono" />
            <button onClick={transfer} disabled={busy || !transferEmail.trim()} className="px-5 py-3 border border-amber-500/50 text-amber-300 text-xs font-black uppercase tracking-widest disabled:opacity-40">Passar o clube</button>
          </div>
          {transferMsg && <p className="text-xs text-white/70 mt-2" role="status">{transferMsg}</p>}
        </div>
      )}
    </div>
  );
}
