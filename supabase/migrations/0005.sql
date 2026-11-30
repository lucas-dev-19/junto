-- Junto — correções de segurança no banco. Idempotente: pode ser aplicada de novo sem erro.
--
-- 1. O app (papel `authenticated`) só pode mudar as colunas que a interface realmente usa.
--    Antes, as policies de UPDATE deixavam trocar qualquer coluna da própria linha: dava para trocar o
--    conversation_id e entrar numa conversa alheia, ou trocar o requester_id e forçar uma amizade.
--    Funções security definer (start_conversation, accept_invite…) rodam como dono e continuam livres.
-- 2. Chamada encerrada não volta a ficar ativa.
-- 3. O idioma da mensagem só aceita formato de código de idioma (ele entra na instrução do tradutor).
-- 4. O limitador só aceita os baldes que o servidor usa: nomes livres deixavam encher a tabela.

-- ---------------------------------------------------------------- 1. colunas que o app pode alterar
create or replace function public.so_colunas_liberadas() returns trigger
language plpgsql set search_path = public as $$
declare liberadas text[] := tg_argv;
begin
  if current_user in ('authenticated', 'anon')
     and (to_jsonb(new) - liberadas) is distinct from (to_jsonb(old) - liberadas) then
    raise exception 'coluna_bloqueada: esta alteração não é permitida' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists so_colunas_liberadas on public.conversation_members;
create trigger so_colunas_liberadas before update on public.conversation_members
  for each row execute function public.so_colunas_liberadas('last_read_at');

drop trigger if exists so_colunas_liberadas on public.friendships;
create trigger so_colunas_liberadas before update on public.friendships
  for each row execute function public.so_colunas_liberadas('status', 'updated_at');

drop trigger if exists so_colunas_liberadas on public.calls;
create trigger so_colunas_liberadas before update on public.calls
  for each row execute function public.so_colunas_liberadas('status', 'answered_at', 'ended_at');

drop trigger if exists so_colunas_liberadas on public.call_participants;
create trigger so_colunas_liberadas before update on public.call_participants
  for each row execute function public.so_colunas_liberadas('joined_at', 'left_at');

drop trigger if exists so_colunas_liberadas on public.profiles;
create trigger so_colunas_liberadas before update on public.profiles
  for each row execute function public.so_colunas_liberadas('display_name', 'primary_language', 'avatar_color', 'updated_at');

-- ---------------------------------------------------------------- 2. estados da chamada
-- tocando → ativa | recusada | encerrada | perdida;  ativa → encerrada;  estados finais não mudam.
create or replace function public.guard_calls_transicao() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and new.status is distinct from old.status then
    if old.status in ('ended', 'declined', 'missed')
       or (old.status = 'active' and new.status <> 'ended') then
      raise exception 'chamada_encerrada: a chamada não pode voltar a %', new.status using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_calls_transicao on public.calls;
create trigger guard_calls_transicao before update on public.calls
  for each row execute function public.guard_calls_transicao();

-- ---------------------------------------------------------------- 3. idioma da mensagem
-- not valid: vale para mensagens novas sem precisar varrer as antigas.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'messages_original_language_formato') then
    alter table public.messages add constraint messages_original_language_formato
      check (original_language ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$') not valid;
  end if;
end $$;

-- ---------------------------------------------------------------- 4. limitador com baldes conhecidos
-- Também aceita janela de até 1 dia, para limites diários por pessoa.
create or replace function public.rate_limit_hit(p_bucket text, p_limit integer, p_window_seconds integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); ws timestamptz; h integer; win integer := greatest(1, least(coalesce(p_window_seconds, 60), 86400));
begin
  if uid is null or coalesce(p_limit, 0) < 1
     or p_bucket is null or p_bucket not in ('translate', 'translate-dia', 'call-session', 'call-session-dia', 'ice') then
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
