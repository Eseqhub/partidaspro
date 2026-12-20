import { supabase } from '../supabase/client';
import { accessFor, normalizeRole, type ClubRole } from '@/core/services/clubAccess';
import { Group } from '@/core/entities/group';

export class GroupRepository {
  private table = 'groups';

  async findById(id: string): Promise<Group | null> {
    const { data, error } = await supabase
      .from(this.table)
      .select('*')
      .eq('id', id)
      .single();

    if (error) return null;
    return data as Group;
  }

  async findBySlug(slug: string): Promise<Group | null> {
    const { data, error } = await supabase
      .from(this.table)
      .select('*')
      .eq('slug', slug)
      .single();

    if (error) return null;
    return data as Group;
  }

  async update(id: string, updates: Partial<Group>): Promise<Group> {
    const { data, error } = await supabase
      .from(this.table)
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data as Group;
  }

  async findAllByOwner(ownerId: string): Promise<Group[]> {
    const { data, error } = await supabase
      .from(this.table)
      .select('*')
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false });

    if (error) return [];
    return data as Group[];
  }

  async verifyPassword(idOrSlug: string, password: string): Promise<boolean> {
    const isUuid = idOrSlug.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    const queryField = isUuid ? 'id' : 'slug';

    const { data, error } = await supabase
      .from(this.table)
      .select('invite_password')
      .eq(queryField, idOrSlug)
      .single();

    if (error || !data) return false;
    return data.invite_password === password;
  }

  async create(group: Omit<Group, 'id' | 'created_at'>): Promise<Group> {
    const { data, error } = await supabase
      .from(this.table)
      .insert(group)
      .select()
      .single();

    if (error) throw error;
    return data as Group;
  }

  /** Função da conta no clube (owner/admin/editor/financeiro/apontador) ou null. */
  async getMyRole(groupId: string, ownerId: string | null | undefined, user: { id: string; email?: string | null } | null): Promise<ClubRole | null> {
    if (!user) return null;
    if (ownerId && ownerId === user.id) return 'owner';
    if (!user.email) return null;
    const { data } = await supabase
      .from('group_roles')
      .select('role')
      .eq('group_id', groupId)
      .ilike('user_email', user.email)
      .maybeSingle();
    return normalizeRole(data?.role ?? null);
  }

  /** Auxiliar ou acima (gerencia partidas). Tesoureiro e apontador não contam. */
  async isEditor(groupId: string, userEmail: string): Promise<boolean> {
    if (!userEmail) return false;
    const { data, error } = await supabase
      .from('group_roles')
      .select('role')
      .eq('group_id', groupId)
      .ilike('user_email', userEmail)
      .maybeSingle();

    if (error || !data) return false;
    return accessFor(normalizeRole(data.role)).canManageMatches;
  }

  async isAdmin(groupId: string, userEmail: string): Promise<boolean> {
    const { data, error } = await supabase
      .from('group_roles')
      .select('role')
      .eq('group_id', groupId)
      .ilike('user_email', userEmail)
      .maybeSingle();

    if (error || !data) return false;
    return data.role === 'admin';
  }

  async addEditor(groupId: string, userEmail: string): Promise<void> {
    const { error } = await supabase
      .from('group_roles')
      .upsert({ group_id: groupId, user_email: userEmail, role: 'editor' });

    if (error) throw error;
  }

  async setRole(groupId: string, userEmail: string, role: Exclude<ClubRole, 'owner'>): Promise<void> {
    const email = userEmail.trim().toLowerCase();
    const { error } = await supabase
      .from('group_roles')
      .upsert({ group_id: groupId, user_email: email, role }, { onConflict: 'group_id,user_email' });
    if (error) throw error;
  }

  /** Passa o clube para outra conta (só o dono). O dono atual vira organizador. */
  async transferOwnership(groupId: string, newOwnerEmail: string): Promise<void> {
    const { error } = await supabase.rpc('transfer_group_ownership', { gid: groupId, new_owner_email: newOwnerEmail.trim() });
    if (error) throw new Error(error.message);
  }

  async addAdmin(groupId: string, userEmail: string): Promise<void> {
    const { error } = await supabase
      .from('group_roles')
      .upsert({ group_id: groupId, user_email: userEmail, role: 'admin' });

    if (error) throw error;
  }
}
