'use client';

// Página antiga do clube: agora tudo fica em /dashboard/[slug]. Redireciona para lá.
import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/infra/supabase/client';

export default function ClubeLegacyRedirect() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  useEffect(() => {
    supabase.from('groups').select('slug').eq('id', id).maybeSingle().then(({ data }) => {
      router.replace(data?.slug ? `/dashboard/${data.slug}` : '/dashboard');
    });
  }, [id, router]);

  return (
    <div className="min-h-screen bg-[#020810] flex items-center justify-center">
      <p className="text-white/50 text-xs font-black uppercase tracking-[0.3em]">Abrindo o clube…</p>
    </div>
  );
}
