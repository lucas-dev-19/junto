-- Junto — notificações no celular e no computador (Web Push), 12/12/2026. Idempotente.
--
-- Cada navegador que aceita as notificações vira uma "inscrição": o endereço do serviço de push do navegador
-- (Google, Mozilla, Apple ou Microsoft) e as duas chaves públicas que cifram o aviso. O servidor do Junto cifra cada
-- aviso para aquele navegador: o serviço de push só repassa, sem conseguir ler.
--
-- 1. Só endereços dos serviços de push conhecidos (o servidor faz pedidos para esse endereço: nada de endereço livre).
-- 2. Cada pessoa vê e apaga só as próprias inscrições; no máximo 10 aparelhos por pessoa.
-- 3. registrar_push(): o navegador que já pertencia a outra conta (troca de conta no mesmo aparelho) passa para quem
--    está logado agora. remover_push(): ao sair da conta ou desligar as notificações.
-- 4. Apagar a conta apaga as inscrições (on delete cascade).

create table if not exists public.push_inscricoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  criada_em timestamptz not null default now(),
  constraint push_endpoint_conhecido check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'),
  constraint push_chaves_formato check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$' and auth ~ '^[A-Za-z0-9_-]{16,30}$')
);
create index if not exists push_inscricoes_user_idx on public.push_inscricoes (user_id);
alter table public.push_inscricoes enable row level security;

drop policy if exists push_ver on public.push_inscricoes;
create policy push_ver on public.push_inscricoes for select to authenticated using (user_id = auth.uid());
drop policy if exists push_apagar on public.push_inscricoes;
create policy push_apagar on public.push_inscricoes for delete to authenticated using (user_id = auth.uid());
-- Sem policy de insert/update: o navegador grava só pela função registrar_push (abaixo). E nem a permissão ele tem.
revoke all on public.push_inscricoes from anon;
revoke insert, update, truncate, references, trigger on public.push_inscricoes from authenticated;

create or replace function public.registrar_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not authenticated'; end if;
  -- O mesmo navegador numa conta só: a inscrição passa para quem está logado agora.
  delete from push_inscricoes where endpoint = p_endpoint and user_id <> me;
  if (select count(*) from push_inscricoes where user_id = me and endpoint <> p_endpoint) >= 10 then
    -- Aparelho novo além do limite: sai a inscrição mais antiga.
    delete from push_inscricoes where id = (select id from push_inscricoes where user_id = me order by criada_em limit 1);
  end if;
  insert into push_inscricoes (user_id, endpoint, p256dh, auth) values (me, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

create or replace function public.remover_push(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_inscricoes where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke execute on function public.registrar_push(text, text, text), public.remover_push(text) from public, anon;
grant execute on function public.registrar_push(text, text, text), public.remover_push(text) to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.registrar_push(text, text, text), public.remover_push(text) to service_role;
  end if;
end $$;
