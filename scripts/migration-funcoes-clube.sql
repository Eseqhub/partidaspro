-- Funções do clube: organizador (admin), auxiliar (editor), tesoureiro (financeiro), apontador.
-- Dá ao organizador delegado o mesmo poder do dono sobre o clube e as funções,
-- e permite ao dono passar o clube para outra conta.

-- Quem é dono ou organizador do clube (security definer evita recursão nas regras de group_roles)
create or replace function public.is_group_admin(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from groups g where g.id = gid and g.owner_id = auth.uid())
      or exists (select 1 from group_roles r
                 where r.group_id = gid and r.role = 'admin'
                   and lower(r.user_email) = lower(auth.jwt() ->> 'email'));
$$;

-- Função da conta atual no clube: owner | admin | editor | financeiro | apontador | null
create or replace function public.my_group_role(gid uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from groups g where g.id = gid and g.owner_id = auth.uid()) then 'owner'
    else (select r.role from group_roles r
          where r.group_id = gid and lower(r.user_email) = lower(auth.jwt() ->> 'email') limit 1)
  end;
$$;

-- Equipe do clube: dono/organizador veem e gerenciam todas as funções
drop policy if exists "Organizador gerencia roles" on group_roles;
create policy "Organizador gerencia roles" on group_roles
  for all using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));

-- Organizador pode editar os dados do clube (o dono continua com a regra própria)
drop policy if exists "Organizador edita clube" on groups;
create policy "Organizador edita clube" on groups
  for update using (public.is_group_admin(id)) with check (public.is_group_admin(id));

-- Passar o clube para outra conta (só o dono). O dono antigo vira organizador.
create or replace function public.transfer_group_ownership(gid uuid, new_owner_email text)
returns text language plpgsql security definer set search_path = public, auth as $$
declare
  new_uid uuid;
  old_email text;
begin
  if not exists (select 1 from groups where id = gid and owner_id = auth.uid()) then
    raise exception 'Só o dono pode passar o clube.';
  end if;
  select id into new_uid from auth.users where lower(email) = lower(trim(new_owner_email)) limit 1;
  if new_uid is null then
    raise exception 'Essa pessoa ainda não tem conta no Partidas Pro. Peça para ela se cadastrar primeiro.';
  end if;
  if new_uid = auth.uid() then
    raise exception 'Você já é o dono.';
  end if;
  old_email := auth.jwt() ->> 'email';
  update groups set owner_id = new_uid where id = gid;
  delete from group_roles where group_id = gid and lower(user_email) = lower(trim(new_owner_email));
  insert into group_roles (group_id, user_email, role) values (gid, lower(old_email), 'admin')
    on conflict (group_id, user_email) do update set role = 'admin';
  return 'ok';
end;
$$;

grant execute on function public.is_group_admin(uuid) to authenticated, anon;
grant execute on function public.my_group_role(uuid) to authenticated, anon;
grant execute on function public.transfer_group_ownership(uuid, text) to authenticated;
