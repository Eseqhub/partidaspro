'use client';

import React, { useEffect, useState } from 'react';
import type { Player } from '@/core/entities/player';

interface Props {
  open: boolean;
  onClose: () => void;
  /** [Time A, Time B, fila 1, fila 2...] */
  teams: Player[][];
  teamNames: [string, string];
  onSave: (teams: Player[][]) => Promise<void> | void;
}

/**
 * Ajuste manual do sorteio: toque num jogador e depois em outro para trocá-los de lugar;
 * ou toque num jogador e depois no título de um time para mandá-lo para lá.
 */
export function AdjustTeamsModal({ open, onClose, teams, teamNames, onSave }: Props) {
  const [draft, setDraft] = useState<Player[][]>(teams);
  const [picked, setPicked] = useState<{ t: number; i: number } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) { setDraft(teams.map(t => [...t])); setPicked(null); } }, [open, teams]);

  if (!open) return null;

  // sempre mostra um espaço de fila vazio para quem quiser tirar alguém de campo
  const columns = [...draft, ...(draft.length < 3 || draft[draft.length - 1].length > 0 ? [[]] : [])];
  const label = (t: number) => (t === 0 ? teamNames[0] : t === 1 ? teamNames[1] : `Fila ${t - 1}`);

  const tapPlayer = (t: number, i: number) => {
    if (!picked) { setPicked({ t, i }); return; }
    if (picked.t === t && picked.i === i) { setPicked(null); return; }
    const next = columns.map(c => [...c]);
    const a = next[picked.t][picked.i];
    next[picked.t][picked.i] = next[t][i];
    next[t][i] = a;
    setDraft(next);
    setPicked(null);
  };

  const tapTeam = (t: number) => {
    if (!picked || picked.t === t) return;
    const next = columns.map(c => [...c]);
    const [p] = next[picked.t].splice(picked.i, 1);
    next[t].push(p);
    setDraft(next);
    setPicked(null);
  };

  const save = async () => {
    setSaving(true);
    const cleaned = [draft[0] ?? [], draft[1] ?? [], ...draft.slice(2).filter(t => t.length > 0)];
    await onSave(cleaned);
    setSaving(false);
    onClose();
  };

  const pickedName = picked ? columns[picked.t][picked.i]?.name : null;

  return (
    <div className="fixed inset-0 z-[70] bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-6" role="dialog" aria-modal="true" aria-label="Ajustar times">
      <div className="w-full max-w-4xl max-h-[92dvh] overflow-y-auto bg-[#0b0b0b] border border-white/10">
        <div className="sticky top-0 bg-[#0b0b0b] border-b border-white/10 px-5 py-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-white font-black uppercase text-lg">Ajustar times</h2>
            <p className="text-[11px] text-white/50 mt-0.5">
              {pickedName
                ? <>Agora toque em outro jogador para trocar com <b className="text-primary">{pickedName}</b>, ou no nome de um time para mandá-lo para lá.</>
                : 'Toque num jogador e depois em outro para trocar os dois de lugar.'}
            </p>
          </div>
          <button onClick={onClose} className="text-white/50 hover:text-white text-xs font-black uppercase tracking-widest">Fechar</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-white/10">
          {columns.map((team, t) => (
            <div key={t} className="bg-[#0b0b0b] p-4">
              <button onClick={() => tapTeam(t)} disabled={!picked || picked.t === t}
                className={`w-full flex items-center justify-between mb-2 pb-2 border-b text-left ${picked && picked.t !== t ? 'border-primary text-primary' : 'border-white/10 text-white/60'}`}>
                <span className="text-[11px] font-black uppercase tracking-[0.2em]">{label(t)}</span>
                <span className="text-[11px] font-black tabular-nums">{team.length}</span>
              </button>
              {team.length === 0 && <p className="text-[11px] text-white/30 py-2">Vazio</p>}
              <ul className="space-y-1">
                {team.map((p, i) => {
                  const on = picked?.t === t && picked?.i === i;
                  return (
                    <li key={p.id}>
                      <button onClick={() => tapPlayer(t, i)}
                        className={`w-full text-left px-3 py-2 text-[13px] font-bold border transition ${on ? 'bg-primary text-black border-primary' : 'border-white/10 text-white hover:border-white/30'}`}>
                        {p.name}
                        <span className={`ml-2 text-[9px] font-black ${on ? 'text-black/60' : 'text-white/35'}`}>
                          {p.posicao_principal || (p.positions as any)?.[0] || ''}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <div className="sticky bottom-0 bg-[#0b0b0b] border-t border-white/10 p-4 flex gap-3">
          <button onClick={onClose} className="flex-1 py-3 border border-white/15 text-white/70 text-[11px] font-black uppercase tracking-widest">Cancelar</button>
          <button onClick={save} disabled={saving} className="flex-[2] py-3 bg-primary text-black text-[11px] font-black uppercase tracking-widest disabled:opacity-50">
            {saving ? 'Salvando…' : 'Salvar times'}
          </button>
        </div>
      </div>
    </div>
  );
}
