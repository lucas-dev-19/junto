-- Junto — LGPD. Idempotente: pode ser aplicada de novo sem erro.
--
-- 1. Registro do aceite da Política de Privacidade (versão e data) e da declaração de maioridade.
--    Só o servidor grava esses campos: no cadastro, a partir do que a pessoa marcou; depois, pela função
--    aceitar_privacidade(). O app não consegue alterar direto (a trava de colunas da 0005 continua valendo).
-- 2. Canal para pedidos sobre dados pessoais (privacidade_pedidos): cada pessoa só cria e vê os próprios.
-- 3. O limitador aceita os baldes novos: exportar dados e excluir conta.

-- ---------------------------------------------------------------- 1. aceite
alter table public.profiles add column if not exists privacidade_versao text;
alter table public.profiles add column if not exists privacidade_aceita_em timestamptz;
alter table public.profiles add column if not exists maior_de_idade boolean not null default false;

-- No cadastro: o app manda privacidade_versao e maior_de_idade nos metadados; o perfil nasce com o aceite registrado.
create or replace function public.registrar_aceite_no_cadastro() returns trigger
language plpgsql security definer set search_path = public as $$
declare meta jsonb;
begin
  select raw_user_meta_data into meta from auth.users where id = new.id;
  if meta->>'privacidade_versao' ~ '^\d{4}-\d{2}-\d{2}$' and meta->>'maior_de_idade' = 'true' then
    new.privacidade_versao := meta->>'privacidade_versao';
    new.privacidade_aceita_em := now();
    new.maior_de_idade := true;
  end if;
  return new;
end $$;
drop trigger if exists registrar_aceite_no_cadastro on public.profiles;
create trigger registrar_aceite_no_cadastro before insert on public.profiles
  for each row execute function public.registrar_aceite_no_cadastro();

-- Depois do cadastro (contas antigas ou política nova): a pessoa aceita pela tela /privacidade/aceitar.
create or replace function public.aceitar_privacidade(p_versao text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sem_login' using errcode = '42501'; end if;
  if p_versao is null or p_versao !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'versao_invalida' using errcode = '22023'; end if;
  update profiles set privacidade_versao = p_versao, privacidade_aceita_em = now(), maior_de_idade = true
    where id = auth.uid();
end $$;
revoke all on function public.aceitar_privacidade(text) from public;
grant execute on function public.aceitar_privacidade(text) to authenticated;

-- ---------------------------------------------------------------- 2. pedidos sobre dados pessoais
create table if not exists public.privacidade_pedidos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  tipo text not null check (tipo in ('duvida', 'acesso', 'correcao', 'exclusao', 'revogacao', 'reclamacao', 'outro')),
  mensagem text not null check (char_length(mensagem) between 1 and 2000),
  status text not null default 'aberto' check (status in ('aberto', 'respondido')),
  criado_em timestamptz not null default now()
);
create index if not exists privacidade_pedidos_user_idx on public.privacidade_pedidos (user_id, criado_em desc);
alter table public.privacidade_pedidos enable row level security;

-- No máximo 5 pedidos por dia por pessoa: o canal não vira depósito de spam.
create or replace function public.privacidade_pedidos_hoje() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from privacidade_pedidos where user_id = auth.uid() and criado_em > now() - interval '1 day';
$$;
revoke all on function public.privacidade_pedidos_hoje() from public;
grant execute on function public.privacidade_pedidos_hoje() to authenticated;

drop policy if exists privacidade_pedidos_criar on public.privacidade_pedidos;
create policy privacidade_pedidos_criar on public.privacidade_pedidos for insert to authenticated
  with check (user_id = auth.uid() and status = 'aberto' and public.privacidade_pedidos_hoje() < 5);
drop policy if exists privacidade_pedidos_ver on public.privacidade_pedidos;
create policy privacidade_pedidos_ver on public.privacidade_pedidos for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------- 3. limitador
create or replace function public.rate_limit_hit(p_bucket text, p_limit integer, p_window_seconds integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); ws timestamptz; h integer; win integer := greatest(1, least(coalesce(p_window_seconds, 60), 86400));
begin
  if uid is null or coalesce(p_limit, 0) < 1
     or p_bucket is null or p_bucket not in ('translate', 'translate-dia', 'call-session', 'call-session-dia', 'ice', 'conta-dados', 'conta-excluir') then
    return jsonb_build_object('ok', false, 'remaining', 0, 'retry_after', win);
  end if;
  ws := to_timestamp(floor(extract(epoch from now()) / win) * win);
  insert into rate_limit_hits (user_id, bucket, window_start, hits) values (uid, p_bucket, ws, 1)
    on conflict (user_id, bucket, window_start) do update set hits = rate_limit_hits.hits + 1
    returning hits into h;
  if random() < 0.01 then delete from rate_limit_hits where window_start < now() - interval '2 days'; end if; -- limpeza oportunista
  return jsonb_build_object('ok', h <= p_limit, 'remaining', greatest(p_limit - h, 0),
    'retry_after', greatest(1, ceil(extract(epoch from (ws + make_interval(secs => win) - now())))::integer));
end $$;
grant execute on function public.rate_limit_hit(text, integer, integer) to authenticated;
