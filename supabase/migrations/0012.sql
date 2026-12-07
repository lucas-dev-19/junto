-- Junto — apagar, editar e mandar fotos nas mensagens. Idempotente: pode ser aplicada de novo sem erro.
--
-- 1. messages ganha edited_at, deleted_at e image_path (foto). Texto vazio só vale com foto ou mensagem apagada.
-- 2. Só quem enviou edita ou apaga a própria mensagem. Apagar limpa texto e foto (fica "Mensagem apagada" para os dois).
--    Mensagem apagada não volta. Editar marca edited_at e apaga as traduções antigas (o app pede a nova).
-- 3. Bucket PRIVADO "fotos-chat": cada pessoa envia na própria pasta (<id>/<nome>.jpg); só vê a foto quem está na
--    conversa da mensagem que usa aquela foto. JPEG de até 2 MB (o app reduz antes de enviar, ~200 KB).
-- 4. A lista de conversas mostra "📷 Foto" e "Mensagem apagada" no lugar do texto vazio.

-- ---------------------------------------------------------------- 1. colunas
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages add column if not exists deleted_at timestamptz;
alter table public.messages add column if not exists image_path text;

alter table public.messages drop constraint if exists messages_original_text_check;
alter table public.messages drop constraint if exists messages_conteudo;
alter table public.messages add constraint messages_conteudo check (
  char_length(original_text) <= 4000
  and (char_length(original_text) >= 1 or image_path is not null or deleted_at is not null));

alter table public.messages drop constraint if exists messages_image_path_formato;
alter table public.messages add constraint messages_image_path_formato
  check (image_path is null or image_path ~ ('^' || sender_id::text || '/[a-z0-9]{1,40}\.jpg$'));

create index if not exists messages_image_path_idx on public.messages (image_path) where image_path is not null;

-- ---------------------------------------------------------------- 2. editar e apagar
drop policy if exists messages_update on public.messages;
create policy messages_update on public.messages for update to authenticated
  using (sender_id = auth.uid()) with check (sender_id = auth.uid());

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
      if new.image_path is distinct from old.image_path then
        raise exception 'coluna_bloqueada: a foto não pode ser trocada' using errcode = '42501';
      end if;
      if new.original_text is distinct from old.original_text then new.edited_at := now();
      else new.edited_at := old.edited_at; end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_messages_edicao on public.messages;
create trigger guard_messages_edicao before update on public.messages
  for each row execute function public.guard_messages_edicao();

drop trigger if exists so_colunas_liberadas on public.messages;
create trigger so_colunas_liberadas before update on public.messages
  for each row execute function public.so_colunas_liberadas('original_text', 'edited_at', 'deleted_at', 'image_path');

-- Texto mudou (editado ou apagado): a tradução antiga não vale mais.
create or replace function public.limpar_traducoes_editadas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.original_text is distinct from old.original_text then
    delete from message_translations where message_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists limpar_traducoes_editadas on public.messages;
create trigger limpar_traducoes_editadas after update on public.messages
  for each row execute function public.limpar_traducoes_editadas();

-- ---------------------------------------------------------------- 3. fotos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-chat', 'fotos-chat', false, 2097152, array['image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Quem pode ver uma foto: quem enviou, ou membro da conversa de uma mensagem que usa a foto.
create or replace function public.pode_ver_foto_chat(caminho text) returns boolean
language sql stable security definer set search_path = public as $$
  select split_part(caminho, '/', 1) = auth.uid()::text
      or exists (select 1 from messages m where m.image_path = caminho and public.is_member(m.conversation_id));
$$;
grant execute on function public.pode_ver_foto_chat(text) to authenticated;

drop policy if exists "fotos_chat_ver" on storage.objects;
create policy "fotos_chat_ver" on storage.objects for select to authenticated
  using (bucket_id = 'fotos-chat' and public.pode_ver_foto_chat(name));

drop policy if exists "fotos_chat_enviar" on storage.objects;
create policy "fotos_chat_enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos-chat' and (storage.foldername(name))[1] = auth.uid()::text
              and name ~ '^[0-9a-f-]{36}/[a-z0-9]{1,40}\.jpg$');

drop policy if exists "fotos_chat_apagar" on storage.objects;
create policy "fotos_chat_apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos-chat' and (storage.foldername(name))[1] = auth.uid()::text);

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
grant execute on function public.conversation_overview() to authenticated;
