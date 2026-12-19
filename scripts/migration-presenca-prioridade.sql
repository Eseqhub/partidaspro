-- Confirmação de presença com prioridade + avisos para todos do clube
-- Rodar uma vez no Supabase: painel → SQL Editor → colar tudo → Run.
-- Pode rodar de novo sem problema (tudo é "if not exists").

-- 1. Tipo do jogador: associado (prioridade), pagante por jogo ou convidado
alter table players add column if not exists member_type text default 'pagante';
update players set member_type = 'associado' where is_mensalista = true and (member_type is null or member_type = 'pagante');
update players set member_type = 'pagante' where member_type is null;

-- 2. Partida: até quantas horas antes do jogo o associado ainda tira a vaga de outro
alter table matches add column if not exists priority_deadline_hours integer default 2;

-- 3. Quem confirmou e quando (a coluna pode já existir)
alter table match_presence add column if not exists confirmed_at timestamptz;

-- 4. Avisos do clube (aparecem no sininho do app para todos)
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references groups(id) on delete cascade,
  match_id uuid references matches(id) on delete cascade,
  kind text not null default 'info',          -- presenca_confirmada | presenca_cancelada | vagas_lotadas | nova_partida
  title text not null,
  body text,
  url text,
  created_at timestamptz default now()
);
create index if not exists idx_notifications_group_created on notifications(group_id, created_at desc);

alter table notifications enable row level security;
drop policy if exists "Avisos do clube" on notifications;
create policy "Avisos do clube" on notifications for all using (true) with check (true);

do $$ begin
  alter publication supabase_realtime add table notifications;
exception when duplicate_object then null; end $$;

-- 5. Avisos no celular: um aparelho pode receber de vários clubes
alter table push_subscriptions drop constraint if exists push_subscriptions_endpoint_key;
create unique index if not exists push_subscriptions_endpoint_group on push_subscriptions(endpoint, group_id);
