-- Maré: aba Diário. Cole tudo no SQL Editor do projeto Maré e clique em Run (uma vez só).
-- O diário é só da dona: não entra no resumo compartilhado e não é enviado ao assistente.

create table public.diario (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  texto text not null check (char_length(texto) between 1 and 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.diario enable row level security;

create policy "dono_select" on public.diario for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "dono_insert" on public.diario for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "dono_update" on public.diario for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "dono_delete" on public.diario for delete to authenticated
  using ((select auth.uid()) = user_id);

create index on public.diario (user_id, created_at desc);
