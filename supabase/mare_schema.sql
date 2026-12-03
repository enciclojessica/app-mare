-- Maré: banco de dados (cole tudo no SQL Editor do projeto Maré e clique em Run)

-- Registro diário
create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null default current_date,
  mood smallint check (mood between -3 and 3),
  sleep_hours numeric(3,1) check (sleep_hours between 0 and 24),
  energy smallint check (energy between 0 and 2),
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, day)
);

-- Remédios (nome e horário conforme a receita)
create table public.medications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  dose text,
  time_of_day time not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.dose_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  medication_id uuid not null references public.medications(id) on delete cascade,
  day date not null default current_date,
  taken boolean not null default true,
  created_at timestamptz not null default now(),
  unique (medication_id, day)
);

-- Consultas (psiquiatra, terapia)
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('psiquiatra','terapia','outro')),
  label text,
  starts_at timestamptz not null,
  weekly boolean not null default false,
  created_at timestamptz not null default now()
);

-- Rumo: metas e passos
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  week_start date not null default date_trunc('week', current_date)::date,
  created_at timestamptz not null default now()
);

create table public.goal_steps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  title text not null,
  minutes smallint,
  done boolean not null default false,
  position smallint not null default 0,
  created_at timestamptz not null default now()
);

-- Tempo de tela (digitado a partir do Bem-estar digital / Tempo de Uso)
create table public.screen_time (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  app text not null,
  minutes integer not null check (minutes between 0 and 1440),
  unique (user_id, day, app)
);

-- Configurações e plano de apoio (uma linha por pessoa)
create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text,
  screen_goal_minutes integer not null default 90,
  phone_off_time time not null default '23:00',
  swaps text[] not null default array['Um passo do Rumo','Caminhar até a praia','Mandar mensagem para alguém'],
  signs_down text[] not null default '{}',
  signs_up text[] not null default '{}',
  helps text,
  how_to_help text,
  contacts jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Compartilhamento do resumo semanal (desligado por padrão)
create table public.shares (
  owner_id uuid not null references auth.users(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (owner_id, viewer_id)
);

-- Segurança: cada pessoa só enxerga e altera os próprios dados
alter table public.checkins enable row level security;
alter table public.medications enable row level security;
alter table public.dose_logs enable row level security;
alter table public.appointments enable row level security;
alter table public.goals enable row level security;
alter table public.goal_steps enable row level security;
alter table public.screen_time enable row level security;
alter table public.settings enable row level security;
alter table public.shares enable row level security;

do $$
declare t text;
begin
  foreach t in array array['checkins','medications','dose_logs','appointments','goals','goal_steps','screen_time','settings'] loop
    execute format('create policy "dono_select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono_insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono_update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono_delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Compartilhamento: só a dona cria/altera; a pessoa convidada só vê que existe
create policy "share_owner_all" on public.shares for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "share_viewer_select" on public.shares for select to authenticated
  using ((select auth.uid()) = viewer_id);

create index on public.checkins (user_id, day);
create index on public.dose_logs (user_id, day);
create index on public.dose_logs (medication_id);
create index on public.goal_steps (goal_id);
create index on public.screen_time (user_id, day);
create index on public.medications (user_id);
create index on public.appointments (user_id);
create index on public.goals (user_id);
create index on public.goal_steps (user_id);
create index on public.shares (viewer_id);

-- Liga o compartilhamento com alguém pelo e-mail (a pessoa precisa ter conta no Maré)
create or replace function public.share_with(viewer_email text, turn_on boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'não autenticada'; end if;
  select id into v from auth.users where lower(email) = lower(viewer_email);
  if v is null then return 'sem_conta'; end if;
  if v = auth.uid() then return 'mesma_pessoa'; end if;
  insert into public.shares (owner_id, viewer_id, enabled)
  values (auth.uid(), v, turn_on)
  on conflict (owner_id, viewer_id) do update set enabled = excluded.enabled;
  return case when turn_on then 'ligado' else 'desligado' end;
end $$;

-- Resumo dos últimos 7 dias: só médias e adesão, nunca anotações.
-- Funciona apenas se a dona ligou o compartilhamento para quem pede.
create or replace function public.weekly_summary(owner uuid)
returns table (day date, mood smallint, sleep_hours numeric, meds_taken int, meds_total int)
language sql
security definer
set search_path = ''
stable
as $$
  select d::date,
         c.mood,
         c.sleep_hours,
         (select count(*)::int from public.dose_logs l where l.user_id = owner and l.day = d::date and l.taken),
         (select count(*)::int from public.medications m where m.user_id = owner and m.active)
  from generate_series(current_date - 6, current_date, interval '1 day') d
  left join public.checkins c on c.user_id = owner and c.day = d::date
  where owner = auth.uid()
     or exists (select 1 from public.shares s
                where s.owner_id = owner and s.viewer_id = auth.uid() and s.enabled)
  order by 1;
$$;

-- Lista quem compartilhou comigo (para a tela de quem recebe o resumo)
create or replace function public.shared_with_me()
returns table (owner_id uuid, display_name text)
language sql
security definer
set search_path = ''
stable
as $$
  select s.owner_id, coalesce(st.display_name, 'Resumo compartilhado')
  from public.shares s
  left join public.settings st on st.user_id = s.owner_id
  where s.viewer_id = auth.uid() and s.enabled;
$$;

revoke execute on function public.share_with(text, boolean) from public, anon;
revoke execute on function public.weekly_summary(uuid) from public, anon;
revoke execute on function public.shared_with_me() from public, anon;
grant execute on function public.share_with(text, boolean) to authenticated;
grant execute on function public.weekly_summary(uuid) to authenticated;
grant execute on function public.shared_with_me() to authenticated;
