-- Junto — conversa mais completa (12/12/2026). Idempotente: pode ser aplicada de novo sem erro.
-- 1. Responder a uma mensagem: messages.reply_to, sempre da mesma conversa e sem troca depois de enviada.
-- 2. Reações com emoji: uma por pessoa em cada mensagem, de uma lista fechada. Tirar a reação deixa o emoji vazio
--    (o Realtime não filtra exclusões; uma atualização chega só para quem está na conversa).
-- 3. Canal privado da conversa (`conversa:<id>`) para o "digitando…": só os membros enviam e recebem.
-- 4. Limitador: baldes novos das notificações e das mensagens de voz.
-- 5. "Visto": usa o last_read_at de conversation_members (membros da conversa já podem lê-lo), agora com a hora do
--    servidor. O navegador mandava a própria hora: com o relógio adiantado, aparecia "Visto" antes de a pessoa ler.

-- ---------------------------------------------------------------- 1. responder
alter table public.messages add column if not exists reply_to uuid references public.messages(id) on delete set null;

create or replace function public.guard_messages_resposta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.reply_to is not null
     and not exists (select 1 from messages where id = new.reply_to and conversation_id = new.conversation_id) then
    raise exception 'resposta_invalida: a mensagem respondida não é desta conversa' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists guard_messages_resposta on public.messages;
create trigger guard_messages_resposta before insert on public.messages
  for each row execute function public.guard_messages_resposta();
-- Depois de enviada, a resposta não muda: reply_to fica fora das colunas liberadas (so_colunas_liberadas, 0012).

-- ---------------------------------------------------------------- 2. reações
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  emoji text check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🙏')),
  updated_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index if not exists message_reactions_conv_idx on public.message_reactions (conversation_id);
alter table public.message_reactions enable row level security;

-- A conversa vem da mensagem (o navegador não escolhe) e a data é do servidor. Mensagem apagada não recebe reação.
create or replace function public.preparar_reacao() returns trigger
language plpgsql security definer set search_path = public as $$
declare m messages;
begin
  select * into m from messages where id = new.message_id;
  if not found then raise exception 'mensagem_inexistente' using errcode = '42501'; end if;
  if m.deleted_at is not null and new.emoji is not null then
    raise exception 'mensagem_apagada: a mensagem já foi apagada' using errcode = '42501';
  end if;
  new.conversation_id := m.conversation_id;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists preparar_reacao on public.message_reactions;
create trigger preparar_reacao before insert or update on public.message_reactions
  for each row execute function public.preparar_reacao();
drop trigger if exists so_colunas_liberadas on public.message_reactions;
create trigger so_colunas_liberadas before update on public.message_reactions
  for each row execute function public.so_colunas_liberadas('emoji', 'updated_at');

drop policy if exists reacoes_ver on public.message_reactions;
create policy reacoes_ver on public.message_reactions for select to authenticated
  using (public.is_member(conversation_id));
drop policy if exists reacoes_criar on public.message_reactions;
create policy reacoes_criar on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(conversation_id) and not public.conversation_has_blocked_pair(conversation_id));
drop policy if exists reacoes_trocar on public.message_reactions;
create policy reacoes_trocar on public.message_reactions for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_member(conversation_id) and not public.conversation_has_blocked_pair(conversation_id));

-- Mensagem apagada para todos: as reações dela somem também (o emoji fica vazio).
create or replace function public.limpar_reacoes_apagadas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update message_reactions set emoji = null where message_id = new.id and emoji is not null;
  end if;
  return new;
end $$;
drop trigger if exists limpar_reacoes_apagadas on public.messages;
create trigger limpar_reacoes_apagadas after update on public.messages
  for each row execute function public.limpar_reacoes_apagadas();

-- ---------------------------------------------------------------- 3. canal da conversa
create or replace function public.pode_usar_canal_da_conversa(topico text) returns boolean
language sql stable security definer set search_path = public as $$
  -- CASE garante que o texto só vira uuid depois de passar pelo formato.
  select case
    when topico ~ '^conversa:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.is_member(substr(topico, 10)::uuid)
    else false
  end;
$$;

do $$ begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists conversa_recebe on realtime.messages';
    execute $p$
      create policy conversa_recebe on realtime.messages for select to authenticated
        using (extension = 'broadcast' and public.pode_usar_canal_da_conversa((select realtime.topic())))
    $p$;
    execute 'drop policy if exists conversa_envia on realtime.messages';
    execute $p$
      create policy conversa_envia on realtime.messages for insert to authenticated
        with check (extension = 'broadcast' and public.pode_usar_canal_da_conversa((select realtime.topic())))
    $p$;
  end if;
end $$;

-- ---------------------------------------------------------------- 4. limitador
-- Baldes novos: notificar (avisos no celular), audio e audio-dia (transcrição das mensagens de voz).
create or replace function public.rate_limit_hit(p_bucket text, p_limit integer, p_window_seconds integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); ws timestamptz; h integer; win integer := coalesce(p_window_seconds, 60);
begin
  if uid is null or coalesce(p_limit, 0) < 1 or win not in (60, 3600, 86400)
     or p_bucket is null or p_bucket not in ('translate', 'translate-dia', 'call-session', 'call-session-dia', 'ice',
       'conta-dados', 'conta-excluir', 'notificar', 'audio', 'audio-dia') then
    return jsonb_build_object('ok', false, 'remaining', 0, 'retry_after', 60);
  end if;
  ws := to_timestamp(floor(extract(epoch from now()) / win) * win);
  insert into rate_limit_hits (user_id, bucket, window_start, hits) values (uid, p_bucket, ws, 1)
    on conflict (user_id, bucket, window_start) do update set hits = rate_limit_hits.hits + 1
    returning hits into h;
  if random() < 0.01 then delete from rate_limit_hits where window_start < now() - interval '2 days'; end if;
  return jsonb_build_object('ok', h <= p_limit, 'remaining', greatest(p_limit - h, 0),
    'retry_after', greatest(1, ceil(extract(epoch from (ws + make_interval(secs => win) - now())))::integer));
end $$;

-- ---------------------------------------------------------------- 5. hora da leitura
create or replace function public.leitura_com_hora_do_servidor() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then new.last_read_at := now(); end if;
  return new;
end $$;
drop trigger if exists leitura_com_hora_do_servidor on public.conversation_members;
create trigger leitura_com_hora_do_servidor before update on public.conversation_members
  for each row execute function public.leitura_com_hora_do_servidor();

-- ---------------------------------------------------------------- Realtime e permissões
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'message_reactions') then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
end $$;

revoke execute on function public.guard_messages_resposta(), public.preparar_reacao(), public.limpar_reacoes_apagadas(),
  public.leitura_com_hora_do_servidor() from public, anon, authenticated;
revoke execute on function public.pode_usar_canal_da_conversa(text), public.rate_limit_hit(text, integer, integer) from public, anon;
grant execute on function public.pode_usar_canal_da_conversa(text), public.rate_limit_hit(text, integer, integer) to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.pode_usar_canal_da_conversa(text), public.rate_limit_hit(text, integer, integer) to service_role;
  end if;
end $$;
