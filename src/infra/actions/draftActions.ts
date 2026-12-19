'use server';

import { supabase } from '../supabase/client';

export async function generateRecruitmentLink(
  groupId: string
): Promise<{ success: boolean; hash?: string; error?: string }> {
  try {
    const { data: existing } = await supabase
      .from('groups')
      .select('recruitment_link_hash, slug')
      .eq('id', groupId)
      .single();

    if (existing?.recruitment_link_hash) return { success: true, hash: existing.recruitment_link_hash };

    const hash = crypto.randomUUID().replace(/-/g, '').substring(0, 16);
    const { error } = await supabase.from('groups').update({ recruitment_link_hash: hash }).eq('id', groupId);
    if (error) throw error;

    return { success: true, hash };
  } catch (err: any) {
    return { success: false, error: err?.message ?? 'Não foi possível gerar o link.' };
  }
}
