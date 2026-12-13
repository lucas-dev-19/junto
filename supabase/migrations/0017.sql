-- Junto — mensagens de voz, 12/12/2026. Idempotente: pode ser aplicada de novo sem erro.
--
-- 1. messages ganha audio_path (arquivo no bucket privado "audios-chat", na pasta de quem enviou) e audio_segundos
--    (1 a 120). Mensagem de voz pode ter texto vazio: o servidor grava a transcrição depois (/api/audio/transcrever),
--    e a transcrição é traduzida como qualquer mensagem. Foto e áudio não vão juntos.
-- 2. O áudio não pode ser trocado; apagar a mensagem limpa o áudio junto (o app apaga o arquivo).
-- 3. Bucket PRIVADO "audios-chat": cada um envia na própria pasta (<id>/<nome>.webm|m4a|ogg), até 2 MB e 100 áudios
--    por dia; só ouve quem está na conversa da mensagem que usa o áudio.
-- 4. A lista de conversas mostra "🎤 Mensagem de voz".

-- ---------------------------------------------------------------- 1. colunas
alter table public.messages add column if not exists audio_path text;
alter table public.messages add column if not exists audio_segundos smallint;

alter table public.messages drop constraint if exists messages_conteudo;
alter table public.messages add constraint messages_conteudo check (
  char_length(original_text) <= 4000
  and (char_length(original_text) >= 1 or image_path is not null or audio_path is not null or deleted_at is not null));

alter table public.messages drop constraint if exists messages_audio_formato;
alter table public.messages add constraint messages_audio_formato check (
  (audio_path is null and audio_segundos is null)
  or (audio_path ~ ('^' || sender_id::text || '/[a-z0-9]{1,40}\.(webm|m4a|ogg)$')
      and audio_segundos is not null and audio_segundos between 1 and 120 and image_path is null));

create index if not exists messages_audio_path_idx on public.messages (audio_path) where audio_path is not null;

-- ---------------------------------------------------------------- 2. editar e apagar
-- Mesma regra da 0013, mais o áudio: não pode ser trocado, e some ao apagar. A transcrição (texto) pode ser corrigida.
create or replace function public.guard_messages_edicao() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    if old.deleted_at is not null then
      raise exception 'mensagem_apagada: a mensagem já foi apagada' using errcode = '42501';
    end if;
    if new.deleted_at is not null then
      -- Apagar para todos: some o conteúdo, fica só o aviso.
      new.original_text := ''; new.image_path := null; new.audio_path := null; new.audio_segundos := null;
      new.deleted_at := now(); new.edited_at := old.edited_at;
    else
      if public.conversation_has_blocked_pair(old.conversation_id) then
        raise exception 'bloqueado: não é possível editar nesta conversa' using errcode = '42501';
      end if;
      if new.image_path is distinct from old.image_path then
        raise exception 'coluna_bloqueada: a foto não pode ser trocada' using errcode = '42501';
      end if;
      if new.audio_path is distinct from old.audio_path or new.audio_segundos is distinct from old.audio_segundos then
        raise exception 'coluna_bloqueada: o áudio não pode ser trocado' using errcode = '42501';
      end if;
      if new.original_text is distinct from old.original_text then new.edited_at := now();
      else new.edited_at := old.edited_at; end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists so_colunas_liberadas on public.messages;
create trigger so_colunas_liberadas before update on public.messages
  for each row execute function public.so_colunas_liberadas('original_text', 'edited_at', 'deleted_at', 'image_path', 'audio_path', 'audio_segundos');

-- ---------------------------------------------------------------- 3. áudios
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audios-chat', 'audios-chat', false, 2097152, array['audio/webm', 'audio/mp4', 'audio/ogg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Quem pode ouvir: quem enviou, ou membro da conversa de uma mensagem que usa o áudio.
create or replace function public.pode_ver_audio_chat(caminho text) returns boolean
language sql stable security definer set search_path = public as $$
  select split_part(caminho, '/', 1) = auth.uid()::text
      or exists (select 1 from messages m where m.audio_path = caminho and public.is_member(m.conversation_id));
$$;
-- Cota: 100 áudios por dia por pessoa (o plano grátis tem 1 GB de Storage). Conta com a RLS de quem envia.
create or replace function public.audios_do_chat_hoje() returns integer
language plpgsql stable set search_path = public as $$
begin
  return (select count(*) from storage.objects
          where bucket_id = 'audios-chat' and (storage.foldername(name))[1] = auth.uid()::text
            and created_at > now() - interval '1 day');
end $$;
-- Áudio já usado numa mensagem não pode ser reenviado com o mesmo nome (trocaria o áudio da mensagem).
create or replace function public.audio_chat_ja_usado(caminho text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from messages where audio_path = caminho and sender_id = auth.uid()); $$;

revoke execute on function public.pode_ver_audio_chat(text), public.audios_do_chat_hoje(), public.audio_chat_ja_usado(text) from public, anon;
grant execute on function public.pode_ver_audio_chat(text), public.audios_do_chat_hoje(), public.audio_chat_ja_usado(text) to authenticated;
revoke execute on function public.guard_messages_edicao() from public, anon, authenticated;

drop policy if exists "audios_chat_ver" on storage.objects;
create policy "audios_chat_ver" on storage.objects for select to authenticated
  using (bucket_id = 'audios-chat' and public.pode_ver_audio_chat(name));
drop policy if exists "audios_chat_enviar" on storage.objects;
create policy "audios_chat_enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'audios-chat' and (storage.foldername(name))[1] = auth.uid()::text
              and name ~ '^[0-9a-f-]{36}/[a-z0-9]{1,40}\.(webm|m4a|ogg)$'
              and not public.audio_chat_ja_usado(name) and public.audios_do_chat_hoje() < 100);
drop policy if exists "audios_chat_apagar" on storage.objects;
create policy "audios_chat_apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'audios-chat' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------- 4. lista de conversas
create or replace function public.conversation_overview()
returns table (
  conversation_id uuid, other_id uuid, other_name text, other_username text,
  other_color text, other_photo text, other_language text,
  last_text text, last_at timestamptz, unread bigint
)
language sql stable security invoker set search_path = public as $$
  select c.id, p.id, p.display_name, p.username, p.avatar_color, p.avatar_path, p.primary_language,
         (select case when m.deleted_at is not null then 'Mensagem apagada'
                      when m.audio_path is not null and m.original_text = '' then '🎤 Mensagem de voz'
                      when m.audio_path is not null then '🎤 ' || m.original_text
                      when m.image_path is not null and m.original_text = '' then '📷 Foto'
                      when m.image_path is not null then '📷 ' || m.original_text
                      else m.original_text end
            from messages m where m.conversation_id = c.id order by created_at desc limit 1),
         c.last_message_at,
         (select count(*) from messages m
            where m.conversation_id = c.id and m.sender_id <> auth.uid() and m.created_at > me.last_read_at
              and m.deleted_at is null)
  from conversation_members me
  join conversations c on c.id = me.conversation_id
  join conversation_members other on other.conversation_id = c.id and other.user_id <> me.user_id
  join profiles p on p.id = other.user_id
  where me.user_id = auth.uid()
  order by c.last_message_at desc;
$$;
revoke execute on function public.conversation_overview() from public, anon;
grant execute on function public.conversation_overview() to authenticated;
