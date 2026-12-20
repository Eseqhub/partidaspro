'use client';

import React, { useEffect, useState } from 'react';
import { enablePush, getPushPermission, pushSupported } from '@/infra/services/pushClient';

type State = 'loading' | 'on' | 'off' | 'denied' | 'ios-install' | 'unsupported';

const isIos = () =>
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);

/**
 * Botão para ativar os avisos no aparelho.
 * No iPhone, o aviso só funciona com o app instalado na Tela de Início (iOS 16.4+):
 * fora dele, mostra o passo a passo para instalar.
 */
export function PushPrompt({ groupIds, compact = false }: { groupIds: string[]; compact?: boolean }) {
  const [state, setState] = useState<State>('loading');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (pushSupported()) {
      const p = getPushPermission();
      setState(p === 'granted' ? 'on' : p === 'denied' ? 'denied' : 'off');
    } else if (isIos() && !isStandalone()) {
      setState('ios-install');
    } else {
      setState('unsupported');
    }
  }, []);

  if (!groupIds.length || state === 'loading' || state === 'unsupported') return null;

  const activate = async () => {
    setBusy(true); setMsg('');
    let ok = false; let reason = '';
    for (const g of groupIds) {
      const r = await enablePush(g);
      ok = r.ok || ok;
      if (!r.ok) reason = r.reason ?? '';
    }
    setBusy(false);
    if (ok) { setState('on'); setMsg('Avisos ligados neste aparelho.'); }
    else if (reason === 'denied') setState('denied');
    else setMsg('Não deu para ligar os avisos agora. Tente de novo.');
  };

  const box = compact ? 'text-xs' : 'text-sm';

  if (state === 'on') {
    return msg ? <p className={`${box} text-primary`} role="status">{msg}</p> : null;
  }

  if (state === 'ios-install') {
    return (
      <div className={`border border-white/10 p-4 ${box} text-white/70 leading-relaxed`}>
        <p className="font-black uppercase tracking-wider text-white text-xs mb-2">Avisos no iPhone</p>
        <ol className="list-decimal pl-5 space-y-1">
          <li>Toque em <strong className="text-white">Compartilhar</strong> (quadrado com seta) no Safari.</li>
          <li>Escolha <strong className="text-white">Adicionar à Tela de Início</strong>.</li>
          <li>Abra o Partidas Pro pelo ícone e toque em <strong className="text-white">Ativar avisos</strong>.</li>
        </ol>
        <p className="text-white/40 text-xs mt-2">O iPhone só entrega avisos de sites instalados assim (iOS 16.4 ou mais novo).</p>
      </div>
    );
  }

  if (state === 'denied') {
    return (
      <p className={`${box} text-white/50`}>
        Os avisos estão bloqueados neste aparelho. Libere nas configurações do navegador (ou do iPhone, em Ajustes › Notificações › Partidas Pro).
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        onClick={activate} disabled={busy}
        className="self-start text-[11px] font-black uppercase tracking-widest text-primary border border-primary/40 px-4 py-3 hover:bg-primary hover:text-black transition disabled:opacity-50"
      >
        {busy ? 'Ativando…' : 'Ativar avisos neste aparelho'}
      </button>
      {msg && <p className="text-xs text-white/60" role="status">{msg}</p>}
    </div>
  );
}
