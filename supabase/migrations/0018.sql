-- Junto — conversas em grupo (até 4 pessoas), 12/12/2026. Idempotente: pode ser aplicada de novo sem erro.
--
-- 1. conversations ganha grupo, nome (1 a 60 caracteres) e criada_por. Ninguém grava direto: só pelas funções abaixo.
-- 2. criar_grupo(nome, amigos): você e mais 2 ou 3 amigos, sem bloqueio entre ninguém; até 20 grupos por dia.
--    adicionar_ao_grupo: só amigo de quem adiciona, sem bloqueio com ninguém do grupo, até 4 pessoas (com trava).
--    sair_do_grupo: o último a sair apaga o grupo. renomear_grupo: qualquer pessoa do grupo.
-- 3. Quem entra num grupo vê só as mensagens a partir da entrada (o histórico anterior fica com quem já estava).
-- 4. Bloqueio entre duas pessoas de um grupo não trava o grupo para os outros (quem bloqueou pode sair do grupo);
--    a conversa 1:1 continua travada. start_conversation continua achando só a conversa 1:1.
-- 5. Chamada no grupo: quem liga chama uma pessoa do grupo e convida as outras já enquanto toca (até 4 na chamada).
-- 6. A lista de conversas passa a ter uma linha por conversa, com o nome do grupo e quem mandou a última mensagem.

-- ---------------------------------------------------------------- 1. colunas
alter table public.conversations add column if not exists grupo boolean not null default false;
alter table public.conversations add column if not exists nome text;
alter table public.conversations add column if not exists criada_por uuid references public.profiles(id) on delete set null;
alter table public.conversations drop constraint if exists conversations_nome_do_grupo;
alter table public.conversations add constraint conversations_nome_do_grupo check (
  (not grupo and nome is null) or (grupo and nome is not null and char_length(btrim(nome)) between 1 and 60 and nome = btrim(nome)));
create index if not exists conversations_criada_por_idx on public.conversations (criada_por, created_at) where grupo;

-- No máximo 4 pessoas no grupo e 2 na conversa 1:1, com trava (dois convites ao mesmo tempo não passam juntos).
create or replace function public.guard_membros_da_conversa() returns trigger
language plpgsql security definer set search_path = public as $$
declare g boolean;
begin
  select grupo into g from conversations where id = new.conversation_id for update;
  if (select count(*) from conversation_members where conversation_id = new.conversation_id) >= (case when g then 4 else 2 end) then
    raise exception 'grupo_cheio: o grupo já tem 4 pessoas' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists guard_membros_da_conversa on public.conversation_members;
create trigger guard_membros_da_conversa before insert on public.conversation_members
  for each row execute function public.guard_membros_da_conversa();

-- ---------------------------------------------------------------- 2. criar, adicionar, sair, renomear
create or replace function public.criar_grupo(p_nome text, p_membros uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_nome text := btrim(coalesce(p_nome, '')); outros uuid[]; a uuid; b uuid; conv uuid;
begin
  if me is null then raise exception 'not authenticated'; end if;
  if char_length(v_nome) not between 1 and 60 then
    raise exception 'nome_invalido: o nome do grupo precisa ter de 1 a 60 caracteres' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct x), '{}') into outros from unnest(coalesce(p_membros, '{}'::uuid[])) x where x is not null and x <> me;
  if cardinality(outros) not between 2 and 3 then
    raise exception 'membros_invalidos: escolha de 2 a 3 amigos' using errcode = '22023';
  end if;
  -- Mensagem igual para qualquer motivo: o erro não revela quem bloqueou quem.
  foreach a in array outros loop
    if not are_friends(me, a) or is_blocked_between(me, a) then
      raise exception 'membros_invalidos: não foi possível criar o grupo com essas pessoas' using errcode = '42501';
    end if;
    foreach b in array outros loop
      if a < b and is_blocked_between(a, b) then
        raise exception 'membros_invalidos: não foi possível criar o grupo com essas pessoas' using errcode = '42501';
      end if;
    end loop;
  end loop;
  if (select count(*) from conversations where criada_por = me and grupo and created_at > now() - interval '1 day') >= 20 then
    raise exception 'rate_limited: muitos grupos criados hoje' using errcode = '42501';
  end if;
  insert into conversations (grupo, nome, criada_por) values (true, v_nome, me) returning id into conv;
  insert into conversation_members (conversation_id, user_id) select conv, x from unnest(array_prepend(me, outros)) x;
  return conv;
end $$;

create or replace function public.adicionar_ao_grupo(p_conversa uuid, p_pessoa uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not authenticated'; end if;
  if not exists (select 1 from conversations where id = p_conversa and grupo) or not is_member(p_conversa) then
    raise exception 'grupo_invalido: grupo não encontrado' using errcode = '42501';
  end if;
  if p_pessoa is null or p_pessoa = me or not are_friends(me, p_pessoa)
     or exists (select 1 from conversation_members m where m.conversation_id = p_conversa and is_blocked_between(m.user_id, p_pessoa)) then
    raise exception 'membros_invalidos: não foi possível adicionar essa pessoa' using errcode = '42501';
  end if;
  insert into conversation_members (conversation_id, user_id) values (p_conversa, p_pessoa) on conflict do nothing;
end $$;

-- Saiu a última pessoa: o grupo e as mensagens deixam de existir, e a função devolve as fotos e os áudios dele
-- para o servidor apagar do Storage (/api/grupos/sair).
create or replace function public.sair_do_grupo(p_conversa uuid) returns table (bucket text, caminho text)
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not authenticated'; end if;
  delete from conversation_members m using conversations c
    where m.conversation_id = p_conversa and m.user_id = me and c.id = m.conversation_id and c.grupo;
  if not found then raise exception 'grupo_invalido: grupo não encontrado' using errcode = '42501'; end if;
  if not exists (select 1 from conversation_members where conversation_id = p_conversa) then
    return query
      select 'fotos-chat'::text, image_path from messages where conversation_id = p_conversa and image_path is not null
      union all
      select 'audios-chat'::text, audio_path from messages where conversation_id = p_conversa and audio_path is not null;
    delete from conversations where id = p_conversa;
  end if;
end $$;

create or replace function public.renomear_grupo(p_conversa uuid, p_nome text) returns void
language plpgsql security definer set search_path = public as $$
declare v_nome text := btrim(coalesce(p_nome, ''));
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if char_length(v_nome) not between 1 and 60 then
    raise exception 'nome_invalido: o nome do grupo precisa ter de 1 a 60 caracteres' using errcode = '22023';
  end if;
  update conversations set nome = v_nome where id = p_conversa and grupo and is_member(p_conversa);
  if not found then raise exception 'grupo_invalido: grupo não encontrado' using errcode = '42501'; end if;
end $$;

-- ---------------------------------------------------------------- 3. histórico só a partir da entrada
create or replace function public.pode_ver_mensagem(conv uuid, criada timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members where conversation_id = conv and user_id = auth.uid() and joined_at <= criada);
$$;
drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
  using (public.pode_ver_mensagem(conversation_id, created_at));
-- Tradução, reação, foto e áudio seguem a mensagem: quem não vê a mensagem não vê o que é dela.
drop policy if exists translations_select on public.message_translations;
create policy translations_select on public.message_translations for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and public.pode_ver_mensagem(m.conversation_id, m.created_at)));
drop policy if exists reacoes_ver on public.message_reactions;
create policy reacoes_ver on public.message_reactions for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and public.pode_ver_mensagem(m.conversation_id, m.created_at)));
create or replace function public.pode_ver_foto_chat(caminho text) returns boolean
language sql stable security definer set search_path = public as $$
  select split_part(caminho, '/', 1) = auth.uid()::text
      or exists (select 1 from messages m where m.image_path = caminho and public.pode_ver_mensagem(m.conversation_id, m.created_at));
$$;
create or replace function public.pode_ver_audio_chat(caminho text) returns boolean
language sql stable security definer set search_path = public as $$
  select split_part(caminho, '/', 1) = auth.uid()::text
      or exists (select 1 from messages m where m.audio_path = caminho and public.pode_ver_mensagem(m.conversation_id, m.created_at));
$$;

-- ---------------------------------------------------------------- 4. bloqueio em grupo
create or replace function public.conversation_has_blocked_pair(conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not coalesce((select grupo from conversations where id = conv), false) and exists (
    select 1 from conversation_members m1
    join conversation_members m2 on m1.conversation_id = m2.conversation_id and m1.user_id <> m2.user_id
    where m1.conversation_id = conv and is_blocked_between(m1.user_id, m2.user_id)
  );
$$;

create or replace function public.start_conversation(other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); conv uuid;
begin
  if me is null then raise exception 'not authenticated'; end if;
  if other is null or other = me then raise exception 'invalid user'; end if;
  if not are_friends(me, other) then raise exception 'not friends'; end if;
  if is_blocked_between(me, other) then raise exception 'blocked'; end if;

  select m1.conversation_id into conv
  from conversation_members m1
  join conversation_members m2 on m1.conversation_id = m2.conversation_id
  join conversations c on c.id = m1.conversation_id and not c.grupo
  where m1.user_id = me and m2.user_id = other
  limit 1;

  if conv is null then
    insert into conversations default values returning id into conv;
    insert into conversation_members (conversation_id, user_id) values (conv, me), (conv, other);
  end if;
  return conv;
end $$;

-- ---------------------------------------------------------------- 5. chamada no grupo
create or replace function public.conversa_em_grupo(conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select grupo from conversations where id = conv), false);
$$;
-- A pessoa está no grupo em que a chamada começou?
create or replace function public.membro_do_grupo_da_chamada(c uuid, pessoa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from calls k join conversations cv on cv.id = k.conversation_id and cv.grupo
                 join conversation_members m on m.conversation_id = cv.id and m.user_id = pessoa
                 where k.id = c);
$$;

drop policy if exists calls_insert on public.calls;
create policy calls_insert on public.calls for insert to authenticated
  with check (caller_id = auth.uid() and status = 'ringing' and public.is_member(conversation_id)
              and (public.amigo_meu(callee_id) or public.conversa_em_grupo(conversation_id)) and not public.bloqueio_comigo(callee_id)
              and exists (select 1 from public.conversation_members m
                          where m.conversation_id = calls.conversation_id and m.user_id = calls.callee_id));

-- Convidar: chamada já atendida, ou (no grupo) já enquanto toca, para quem é do grupo.
create or replace function public.call_invite_allowed(c uuid, invitee uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from calls k
    where k.id = c
      and (k.status = 'active' or (k.status = 'ringing' and public.membro_do_grupo_da_chamada(c, invitee)))
      and invitee not in (k.caller_id, k.callee_id)
      and not is_blocked_between(k.caller_id, invitee)
      and not is_blocked_between(k.callee_id, invitee)
      and not exists (select 1 from call_invites i where i.call_id = c and is_blocked_between(i.user_id, invitee))
  );
$$;
drop policy if exists call_invites_insert on public.call_invites;
create policy call_invites_insert on public.call_invites for insert to authenticated
  with check (invited_by = auth.uid() and public.is_call_member(call_id)
              and (public.amigo_meu(user_id) or public.membro_do_grupo_da_chamada(call_id, user_id))
              and not public.bloqueio_comigo(user_id) and public.call_invite_allowed(call_id, user_id)
              and public.call_invite_count(call_id) < 2);

-- ---------------------------------------------------------------- 6. lista de conversas
-- A lista nova (com grupos) tem outro formato: fica numa função nova. A antiga continua respondendo no mesmo formato,
-- só sem os grupos, para a versão do site que ainda estiver no ar durante a publicação. Pode sair numa migration futura.
create or replace function public.lista_de_conversas()
returns table (
  conversation_id uuid, grupo boolean, nome text, membros integer,
  other_id uuid, other_name text, other_username text, other_color text, other_photo text, other_language text,
  last_text text, last_sender_id uuid, last_sender_name text, last_at timestamptz, unread bigint
)
language sql stable security invoker set search_path = public as $$
  select c.id, c.grupo, c.nome,
         (select count(*)::integer from conversation_members x where x.conversation_id = c.id),
         p.id, p.display_name, p.username, p.avatar_color, p.avatar_path, p.primary_language,
         lm.texto, lm.sender_id, lp.display_name,
         c.last_message_at,
         (select count(*) from messages m
            where m.conversation_id = c.id and m.sender_id <> auth.uid() and m.created_at > me.last_read_at
              and m.deleted_at is null)
  from conversation_members me
  join conversations c on c.id = me.conversation_id
  left join lateral (select o.user_id from conversation_members o
                     where not c.grupo and o.conversation_id = c.id and o.user_id <> me.user_id limit 1) o on true
  left join profiles p on p.id = o.user_id
  left join lateral (select m.sender_id,
                            case when m.deleted_at is not null then 'Mensagem apagada'
                                 when m.audio_path is not null and m.original_text = '' then '🎤 Mensagem de voz'
                                 when m.audio_path is not null then '🎤 ' || m.original_text
                                 when m.image_path is not null and m.original_text = '' then '📷 Foto'
                                 when m.image_path is not null then '📷 ' || m.original_text
                                 else m.original_text end as texto
                     from messages m where m.conversation_id = c.id order by m.created_at desc limit 1) lm on true
  left join profiles lp on lp.id = lm.sender_id
  -- Conversa 1:1 com alguém que bloqueou ou foi bloqueado some da lista (o perfil fica oculto), como antes.
  where me.user_id = auth.uid() and (c.grupo or p.id is not null)
  order by c.last_message_at desc;
$$;

create or replace function public.conversation_overview()
returns table (
  conversation_id uuid, other_id uuid, other_name text, other_username text,
  other_color text, other_photo text, other_language text,
  last_text text, last_at timestamptz, unread bigint
)
language sql stable security invoker set search_path = public as $$
  select conversation_id, other_id, other_name, other_username, other_color, other_photo, other_language,
         last_text, last_at, unread
  from public.lista_de_conversas() where not grupo;
$$;

-- ---------------------------------------------------------------- permissões e tempo real
revoke execute on function public.criar_grupo(text, uuid[]), public.adicionar_ao_grupo(uuid, uuid), public.sair_do_grupo(uuid),
  public.renomear_grupo(uuid, text), public.pode_ver_mensagem(uuid, timestamptz), public.conversa_em_grupo(uuid),
  public.membro_do_grupo_da_chamada(uuid, uuid), public.conversation_overview(), public.lista_de_conversas(), public.conversation_has_blocked_pair(uuid),
  public.start_conversation(uuid), public.call_invite_allowed(uuid, uuid), public.pode_ver_foto_chat(text),
  public.pode_ver_audio_chat(text) from public, anon;
grant execute on function public.criar_grupo(text, uuid[]), public.adicionar_ao_grupo(uuid, uuid), public.sair_do_grupo(uuid),
  public.renomear_grupo(uuid, text), public.pode_ver_mensagem(uuid, timestamptz), public.conversa_em_grupo(uuid),
  public.membro_do_grupo_da_chamada(uuid, uuid), public.conversation_overview(), public.lista_de_conversas(), public.conversation_has_blocked_pair(uuid),
  public.start_conversation(uuid), public.call_invite_allowed(uuid, uuid), public.pode_ver_foto_chat(text),
  public.pode_ver_audio_chat(text) to authenticated;
revoke execute on function public.guard_membros_da_conversa() from public, anon, authenticated;

-- Nome do grupo trocado aparece na hora para quem está com o grupo aberto.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations') then
    alter publication supabase_realtime add table public.conversations;
  end if;
end $$;
