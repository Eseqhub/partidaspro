import React from 'react';
import { MEMBER_TYPES, type MemberType } from '@/core/services/presenceQueue';

/** Selo do tipo do jogador: ASSOC (prioridade), PAG (pagante por jogo), CONV (convidado). */
export function MemberTypeBadge({ t, className = '' }: { t: MemberType; className?: string }) {
  const cls = t === 'associado' ? 'bg-primary text-black' : t === 'pagante' ? 'bg-white/15 text-white' : 'border border-white/20 text-white/60';
  return (
    <span title={MEMBER_TYPES[t].label} className={`px-1.5 py-0.5 text-[9px] font-black tracking-widest shrink-0 ${cls} ${className}`}>
      {MEMBER_TYPES[t].short}
    </span>
  );
}
