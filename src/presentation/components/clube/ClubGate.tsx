'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/infra/supabase/client';
import { GroupRepository } from '@/infra/repositories/GroupRepository';
import { accessFor, type ClubAccess } from '@/core/services/clubAccess';

/** Lê a função da conta no clube do slug. */
export function useClubAccess(slug: string) {
  const [state, setState] = useState<{ loading: boolean; access: ClubAccess; groupId: string | null }>({
    loading: true, access: accessFor(null), groupId: null,
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      const repo = new GroupRepository();
      const [{ data: { user } }, group] = await Promise.all([supabase.auth.getUser(), repo.findBySlug(slug)]);
      const role = group ? await repo.getMyRole(group.id, group.owner_id, user ?? null).catch(() => null) : null;
      if (alive) setState({ loading: false, access: accessFor(role), groupId: group?.id ?? null });
    })();
    return () => { alive = false; };
  }, [slug]);

  return state;
}

/** Mostra a página só para quem tem a permissão; os demais veem um aviso. */
export function ClubGate({ slug, allow, what, children }: {
  slug: string;
  allow: (a: ClubAccess) => boolean;
  what: string;
  children: React.ReactNode;
}) {
  const { loading, access } = useClubAccess(slug);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#020810] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" aria-label="Carregando" />
      </div>
    );
  }

  if (!allow(access)) {
    return (
      <div className="min-h-screen bg-[#020810] flex items-center justify-center px-6">
        <div className="max-w-md text-center">
          <p className="text-white text-2xl font-black uppercase tracking-tight">Sem acesso</p>
          <p className="text-white/60 text-sm mt-3 leading-relaxed">{what}</p>
          <Link href={`/dashboard/${slug}`} className="inline-block mt-6 px-5 py-3 border border-white/20 text-white text-xs font-black uppercase tracking-widest hover:border-white/50">
            Voltar ao clube
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
