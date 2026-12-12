-- Junto — segurança (12/12/2026): correções da auditoria do banco. Idempotente.
-- 1. datas e campos que só o servidor define
-- 2. amizade e bloqueio só do próprio usuário (antes dava para consultar o de qualquer par)
-- 3. cor do avatar só #RRGGBB (texto livre virava rastreador via CSS)
-- 4. em conversa com bloqueio, mensagem antiga pode ser apagada mas não editada
-- 5. chamada em grupo: bloqueio entre todos os convidados e limite de 4 pessoas sem corrida
-- 6. cotas do plano gratuito (limitador, convites, denúncias, mensagens por dia, arquivos no Storage)
-- 7. maioridade e data do aceite da política: só a própria pessoa vê
-- 8. tradução não volta para mensagem apagada
-- 9. funções do banco fechadas para visitante sem login (anon)

-- ---------------------------------------------------------------- 1. campos do servidor
-- O navegador escolhia created_at (furava os limites, que contam só linhas recentes, e fixava conversa no topo
-- com data no futuro), o código e a validade do convite, e podia já inserir mensagem "apagada" ou "editada".
create or replace function public.forcar_campos_do_servidor() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    case tg_table_name
      when 'messages' then new.created_at := now(); new.edited_at := null; new.deleted_at := null;
      when 'calls' then new.created_at := now(); new.answered_at := null; new.ended_at := null;
      when 'invites' then new.created_at := now(); new.expires_at := now() + interval '7 days';
        new.code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 18);
      when 'privacidade_pedidos' then new.criado_em := now();
      else new.created_at := now();
    end case;
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['messages', 'calls', 'friendships', 'call_invites', 'invites', 'reports', 'privacidade_pedidos'] loop
    execute format('drop trigger if exists forcar_campos_do_servidor on public.%I', t);
    execute format('create trigger forcar_campos_do_servidor before insert on public.%I for each row execute function public.forcar_campos_do_servidor()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- 2. amizade e bloqueio
-- are_friends(a, b) e is_blocked_between(a, b) aceitavam qualquer par de ids: com a lista de perfis, qualquer conta
-- montava o grafo de amizades e de bloqueios. Agora o navegador só pergunta sobre si mesmo; as funções genéricas
-- continuam sendo usadas por dentro das funções SECURITY DEFINER (que rodam como dono).
create or replace function public.bloqueio_comigo(outro uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.is_blocked_between(auth.uid(), outro); $$;
create or replace function public.amigo_meu(outro uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.are_friends(auth.uid(), outro); $$;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (not public.bloqueio_comigo(id));

drop policy if exists friendships_insert on public.friendships;
create policy friendships_insert on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending' and not public.bloqueio_comigo(addressee_id));

-- Também exige que quem recebe a chamada seja membro da conversa informada.
drop policy if exists calls_insert on public.calls;
create policy calls_insert on public.calls for insert to authenticated
  with check (caller_id = auth.uid() and status = 'ringing' and public.is_member(conversation_id)
              and public.amigo_meu(callee_id) and not public.bloqueio_comigo(callee_id)
              and exists (select 1 from public.conversation_members m
                          where m.conversation_id = calls.conversation_id and m.user_id = calls.callee_id));

drop policy if exists call_invites_insert on public.call_invites;
create policy call_invites_insert on public.call_invites for insert to authenticated
  with check (invited_by = auth.uid() and public.is_call_member(call_id) and public.amigo_meu(user_id)
              and not public.bloqueio_comigo(user_id) and public.call_invite_allowed(call_id, user_id)
              and public.call_invite_count(call_id) < 2);

-- ---------------------------------------------------------------- 3. cor do avatar
-- O app usa a cor em style={{ background }}: texto livre como url(https://...) fazia quem visse o avatar
-- avisar outro site (IP, horário). Só cor #RRGGBB.
update public.profiles set avatar_color = '#5B4FE0' where avatar_color !~ '^#[0-9A-Fa-f]{6}$';
alter table public.profiles drop constraint if exists profiles_avatar_color_formato;
alter table public.profiles add constraint profiles_avatar_color_formato check (avatar_color ~ '^#[0-9A-Fa-f]{6}$');

-- ---------------------------------------------------------------- 4. editar com bloqueio
-- Mesma regra da 0012, mais: se há bloqueio entre membros da conversa, editar é recusado (apagar continua valendo).
create or replace function public.guard_messages_edicao() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    if old.deleted_at is not null then
      raise exception 'mensagem_apagada: a mensagem já foi apagada' using errcode = '42501';
    end if;
    if new.deleted_at is not null then
      -- Apagar para todos: some o conteúdo, fica só o aviso.
      new.original_text := ''; new.image_path := null; new.deleted_at := now(); new.edited_at := old.edited_at;
    else
      if public.conversation_has_blocked_pair(old.conversation_id) then
        raise exception 'bloqueado: não é possível editar nesta conversa' using errcode = '42501';
      end if;
      if new.image_path is distinct from old.image_path then
        raise exception 'coluna_bloqueada: a foto não pode ser trocada' using errcode = '42501';
      end if;
      if new.original_text is distinct from old.original_text then new.edited_at := now();
      else new.edited_at := old.edited_at; end if;
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- 5. chamada em grupo
-- Ninguém bloqueado por qualquer pessoa da chamada entra (antes só caller e callee eram conferidos).
create or replace function public.call_invite_allowed(c uuid, invitee uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from calls k
    where k.id = c and k.status = 'active'
      and invitee not in (k.caller_id, k.callee_id)
      and not is_blocked_between(k.caller_id, invitee)
      and not is_blocked_between(k.callee_id, invitee)
      and not exists (select 1 from call_invites i where i.call_id = c and is_blocked_between(i.user_id, invitee))
  );
$$;
-- Limite de 2 convidados (4 pessoas) com trava: dois convites ao mesmo tempo não passam juntos.
create or replace function public.guard_call_invites_limite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from calls where id = new.call_id for update;
  if (select count(*) from call_invites where call_id = new.call_id) >= 2 then
    raise exception 'chamada_cheia: a chamada já tem 4 pessoas' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists guard_call_invites_limite on public.call_invites;
create trigger guard_call_invites_limite before insert on public.call_invites
  for each row execute function public.guard_call_invites_limite();

-- ---------------------------------------------------------------- 6. cotas do plano gratuito
-- Limitador: só as janelas que o app usa (cada janela diferente criava uma linha nova: dava para encher o banco).
create or replace function public.rate_limit_hit(p_bucket text, p_limit integer, p_window_seconds integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); ws timestamptz; h integer; win integer := coalesce(p_window_seconds, 60);
begin
  if uid is null or coalesce(p_limit, 0) < 1 or win not in (60, 3600, 86400)
     or p_bucket is null or p_bucket not in ('translate', 'translate-dia', 'call-session', 'call-session-dia', 'ice', 'conta-dados', 'conta-excluir') then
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

-- Mensagens: além de 60 por minuto, no máximo 3.000 por dia por pessoa.
create or replace function public.guard_messages_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from messages where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'rate_limited: muitas mensagens em pouco tempo' using errcode = 'P0001';
  end if;
  if (select count(*) from messages where sender_id = new.sender_id and created_at > now() - interval '1 day') >= 3000 then
    raise exception 'rate_limited: limite diário de mensagens' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Convites válidos ao mesmo tempo e denúncias por dia: no máximo 30.
create or replace function public.convites_ativos() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from invites where inviter_id = auth.uid() and expires_at > now(); $$;
create or replace function public.denuncias_hoje() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from reports where reporter_id = auth.uid() and created_at > now() - interval '1 day'; $$;
drop policy if exists invites_insert on public.invites;
create policy invites_insert on public.invites for insert to authenticated
  with check (inviter_id = auth.uid() and public.convites_ativos() < 30);
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and public.denuncias_hoje() < 30);

-- Storage: no máximo 5 fotos de perfil guardadas e 100 fotos do chat por dia por pessoa (o plano grátis tem 1 GB).
-- Contam com a RLS de quem envia (cada um enxerga a própria pasta). plpgsql: as colunas só são conferidas ao rodar.
create or replace function public.fotos_de_perfil_guardadas() returns integer
language plpgsql stable set search_path = public as $$
begin
  return (select count(*) from storage.objects
          where bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
end $$;
create or replace function public.fotos_do_chat_hoje() returns integer
language plpgsql stable set search_path = public as $$
begin
  return (select count(*) from storage.objects
          where bucket_id = 'fotos-chat' and (storage.foldername(name))[1] = auth.uid()::text
            and created_at > now() - interval '1 day');
end $$;
-- Foto já usada numa mensagem não pode ser reenviada com o mesmo nome (apagar e reenviar trocava a foto da mensagem).
create or replace function public.foto_chat_ja_usada(caminho text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from messages where image_path = caminho and sender_id = auth.uid()); $$;

drop policy if exists "avatars_enviar_propria_pasta" on storage.objects;
create policy "avatars_enviar_propria_pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
              and name ~ '^[0-9a-f-]{36}/[a-z0-9]{1,40}\.jpg$' and public.fotos_de_perfil_guardadas() < 5);
drop policy if exists "fotos_chat_enviar" on storage.objects;
create policy "fotos_chat_enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos-chat' and (storage.foldername(name))[1] = auth.uid()::text
              and name ~ '^[0-9a-f-]{36}/[a-z0-9]{1,40}\.jpg$'
              and not public.foto_chat_ja_usada(name) and public.fotos_do_chat_hoje() < 100);

-- ---------------------------------------------------------------- 7. dados do aceite só para o dono
-- Qualquer conta lia maior_de_idade e privacidade_aceita_em de todos os perfis. Agora o navegador lê só as colunas
-- públicas; a própria pessoa vê tudo pela função meu_perfil() (usada na exportação de dados).
revoke select on public.profiles from authenticated;
grant select (id, username, display_name, primary_language, avatar_color, avatar_path, privacidade_versao, created_at, updated_at)
  on public.profiles to authenticated;
create or replace function public.meu_perfil() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(p) from profiles p where p.id = auth.uid(); $$;

-- ---------------------------------------------------------------- 8. tradução de mensagem apagada
-- Se a mensagem é apagada enquanto o tradutor responde, a tradução chegava depois da limpeza e ficava visível.
create or replace function public.traducao_so_de_mensagem_viva() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from messages where id = new.message_id and deleted_at is not null) then return null; end if;
  return new;
end $$;
drop trigger if exists traducao_so_de_mensagem_viva on public.message_translations;
create trigger traducao_so_de_mensagem_viva before insert or update on public.message_translations
  for each row execute function public.traducao_so_de_mensagem_viva();

-- ---------------------------------------------------------------- 9. funções fechadas para anon
-- Visitante sem login não precisa de nenhuma função do banco (o cadastro roda como serviço do Auth).
-- Toda função existente: sem acesso para PUBLIC e anon; acesso explícito para quem usa (authenticated, service_role).
-- As genéricas de amizade e bloqueio ficam só para o dono do banco (usadas por dentro das SECURITY DEFINER).
-- Função nova numa migration futura: "revoke execute ... from public, anon" e "grant execute ... to authenticated"
-- (o acesso de PUBLIC é padrão global do Postgres). O teste "nenhuma função do banco roda para visitante" reprova se faltar.
revoke execute on all functions in schema public from public;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.is_blocked_between(uuid, uuid), public.are_friends(uuid, uuid) from authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on all functions in schema public from anon';
    -- Tira também o acesso que o Supabase dá a anon em toda função nova (o de PUBLIC continua: veja acima).
    execute 'alter default privileges in schema public revoke execute on functions from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on all functions in schema public to service_role';
  end if;
  -- O cadastro (trigger em auth.users) roda como o serviço do Auth.
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    execute 'grant execute on function public.handle_new_user() to supabase_auth_admin';
  end if;
end $$;
