-- Maré, fase 2: assistente de carreira na tela Rumo, com travas de uso.
-- Cole tudo no SQL Editor do projeto Maré e clique em Run (uma vez só).
--
-- Travas:
--   1. Só quem estiver na lista assistente_acesso pode usar (contas novas não usam).
--   2. Limite por pessoa: 10 mensagens por dia e 150 por mês (ajustáveis por pessoa).
--   3. Teto do app inteiro: 200 mensagens por mês, somando todo mundo.
-- Com esses números o gasto máximo fica perto de US$ 3 por mês (limite no Console: US$ 5).
-- O dia e o mês são contados no horário de Brasília.
-- As conversas não são gravadas no banco; só a contagem de mensagens.

create table public.assistente_acesso (
  user_id uuid primary key references auth.users(id) on delete cascade,
  limite_dia smallint not null default 10 check (limite_dia between 0 and 200),
  limite_mes smallint not null default 150 check (limite_mes between 0 and 3000),
  created_at timestamptz not null default now()
);

create table public.assistente_uso (
  user_id uuid not null references auth.users(id) on delete cascade,
  dia date not null,
  mensagens smallint not null default 0,
  primary key (user_id, dia)
);

create table public.assistente_config (
  id boolean primary key default true check (id),
  limite_global_mes integer not null default 200 check (limite_global_mes >= 0)
);
insert into public.assistente_config (id) values (true);

alter table public.assistente_acesso enable row level security;
alter table public.assistente_uso enable row level security;
alter table public.assistente_config enable row level security;

-- Cada pessoa só vê a própria linha. Ninguém altera pelo app: a contagem
-- só muda pela função abaixo, e o acesso só é dado aqui no SQL Editor.
create policy "dono_select" on public.assistente_acesso for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "dono_select" on public.assistente_uso for select to authenticated
  using ((select auth.uid()) = user_id);

create index on public.assistente_uso (dia);

-- Situação atual (sem contar mensagem). Usada pela tela para mostrar o saldo.
create or replace function public.assistente_status()
returns jsonb
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  u uuid := auth.uid();
  a public.assistente_acesso%rowtype;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  inicio_mes date := date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date;
  usados_dia int;
  usados_mes int;
  global_mes int;
  lim_global int;
begin
  if u is null then return jsonb_build_object('ok', false, 'motivo', 'sem_login'); end if;
  select * into a from public.assistente_acesso where user_id = u;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sem_acesso'); end if;

  select coalesce(sum(mensagens), 0) into usados_dia from public.assistente_uso where user_id = u and dia = hoje;
  select coalesce(sum(mensagens), 0) into usados_mes from public.assistente_uso where user_id = u and dia >= inicio_mes;
  select coalesce(sum(mensagens), 0) into global_mes from public.assistente_uso where dia >= inicio_mes;
  select limite_global_mes into lim_global from public.assistente_config where id;

  return jsonb_build_object(
    'ok', usados_dia < a.limite_dia and usados_mes < a.limite_mes and global_mes < coalesce(lim_global, 0),
    'motivo', case
      when usados_dia >= a.limite_dia then 'limite_dia'
      when usados_mes >= a.limite_mes then 'limite_mes'
      when global_mes >= coalesce(lim_global, 0) then 'limite_global'
      else null end,
    'restam_dia', greatest(a.limite_dia - usados_dia, 0),
    'restam_mes', greatest(a.limite_mes - usados_mes, 0)
  );
end $$;

-- Confere as travas e, se estiver tudo certo, conta 1 mensagem.
-- Chamada pelo servidor do app antes de cada pedido à IA.
create or replace function public.assistente_registrar_uso()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  st jsonb;
begin
  if u is null then return jsonb_build_object('ok', false, 'motivo', 'sem_login'); end if;
  -- Uma contagem por vez, para duas mensagens simultâneas não furarem o teto.
  perform pg_advisory_xact_lock(hashtext('mare_assistente_uso'));
  st := public.assistente_status();
  if not (st->>'ok')::boolean then return st; end if;

  insert into public.assistente_uso (user_id, dia, mensagens)
  values (u, (now() at time zone 'America/Sao_Paulo')::date, 1)
  on conflict (user_id, dia) do update set mensagens = public.assistente_uso.mensagens + 1;

  return jsonb_set(jsonb_set(st,
    '{restam_dia}', to_jsonb((st->>'restam_dia')::int - 1)),
    '{restam_mes}', to_jsonb((st->>'restam_mes')::int - 1));
end $$;

revoke execute on function public.assistente_status() from public, anon;
revoke execute on function public.assistente_registrar_uso() from public, anon;
grant execute on function public.assistente_status() to authenticated;
grant execute on function public.assistente_registrar_uso() to authenticated;

-- ============================================================
-- Liberar o assistente para alguém (a pessoa precisa já ter conta no Maré).
-- Troque o e-mail e rode só esta linha:
--
--   insert into public.assistente_acesso (user_id)
--   select id from auth.users where lower(email) = lower('EMAIL_DA_PESSOA');
--
-- Mudar os limites de uma pessoa:
--   update public.assistente_acesso set limite_dia = 10, limite_mes = 150
--   where user_id = (select id from auth.users where lower(email) = lower('EMAIL_DA_PESSOA'));
--
-- Mudar o teto do app inteiro (por mês):
--   update public.assistente_config set limite_global_mes = 200;
--
-- Desligar o assistente para todo mundo na hora:
--   update public.assistente_config set limite_global_mes = 0;
-- ============================================================
