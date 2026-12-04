-- Maré: ondas várias vezes ao dia, condições de saúde e vários horários por remédio.
-- Cole tudo no SQL Editor do projeto Maré e clique em Run (uma vez só).

-- ============ Ondas (humor) quantas vezes quiser ============
create table public.ondas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  day date not null default (now() at time zone 'America/Sao_Paulo')::date,
  mood smallint not null check (mood between -3 and 3),
  nota text check (char_length(nota) <= 1000)
);
alter table public.ondas enable row level security;
create policy "dono_select" on public.ondas for select to authenticated using ((select auth.uid()) = user_id);
create policy "dono_insert" on public.ondas for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "dono_delete" on public.ondas for delete to authenticated using ((select auth.uid()) = user_id);
create index on public.ondas (user_id, day);

-- O registro do dia guarda a última onda (mood) e a mais baixa e a mais alta do dia.
alter table public.checkins add column if not exists mood_min smallint check (mood_min between -3 and 3);
alter table public.checkins add column if not exists mood_max smallint check (mood_max between -3 and 3);

create or replace function public.ondas_resumo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := coalesce(new.user_id, old.user_id);
  d date := coalesce(new.day, old.day);
  ultima smallint; menor smallint; maior smallint;
begin
  select mood into ultima from public.ondas where user_id = u and day = d order by at desc limit 1;
  select min(mood), max(mood) into menor, maior from public.ondas where user_id = u and day = d;
  insert into public.checkins (user_id, day, mood, mood_min, mood_max) values (u, d, ultima, menor, maior)
  on conflict (user_id, day) do update set mood = excluded.mood, mood_min = excluded.mood_min, mood_max = excluded.mood_max;
  return null;
end $$;

create trigger ondas_resumo after insert or delete on public.ondas
  for each row execute function public.ondas_resumo();

-- Os humores já registrados viram a primeira onda de cada dia.
insert into public.ondas (user_id, at, day, mood)
select user_id, created_at, day, mood from public.checkins where mood is not null;

-- ============ Condições de saúde ============
create table public.condicoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 80),
  created_at timestamptz not null default now()
);
alter table public.condicoes enable row level security;
create policy "dono_select" on public.condicoes for select to authenticated using ((select auth.uid()) = user_id);
create policy "dono_insert" on public.condicoes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "dono_update" on public.condicoes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "dono_delete" on public.condicoes for delete to authenticated using ((select auth.uid()) = user_id);

-- ============ Remédios: condição e vários horários ============
alter table public.medications add column if not exists condicao_id uuid references public.condicoes(id) on delete set null;
alter table public.medications add column if not exists horarios time[];
update public.medications set horarios = array[time_of_day] where horarios is null;
alter table public.medications alter column horarios set not null;
alter table public.medications add constraint medications_horarios_qtd check (cardinality(horarios) between 1 and 8);

-- Cada dose marcada passa a ter o seu horário.
alter table public.dose_logs add column if not exists horario time;
update public.dose_logs l set horario = m.time_of_day from public.medications m where m.id = l.medication_id and l.horario is null;

-- Se alguma marcação chegar sem horário, usa o primeiro horário do remédio.
create or replace function public.dose_horario_padrao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.horario is null then
    select time_of_day into new.horario from public.medications where id = new.medication_id;
  end if;
  return new;
end $$;
create trigger dose_horario_padrao before insert on public.dose_logs
  for each row execute function public.dose_horario_padrao();

alter table public.dose_logs alter column horario set not null;
alter table public.dose_logs drop constraint if exists dose_logs_medication_id_day_key;
alter table public.dose_logs add constraint dose_logs_medicamento_dia_horario_key unique (medication_id, day, horario);

-- Resumo de 7 dias: o total passa a contar cada horário como uma dose.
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
         (select coalesce(sum(cardinality(m.horarios)), 0)::int from public.medications m where m.user_id = owner and m.active)
  from generate_series(current_date - 6, current_date, interval '1 day') d
  left join public.checkins c on c.user_id = owner and c.day = d::date
  where owner = auth.uid()
     or exists (select 1 from public.shares s
                where s.owner_id = owner and s.viewer_id = auth.uid() and s.enabled)
  order by 1;
$$;
