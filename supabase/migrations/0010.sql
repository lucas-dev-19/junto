-- Junto — foto de perfil. Idempotente: pode ser aplicada de novo sem erro.
--
-- 1. profiles.avatar_path guarda só o caminho da foto no Storage (<id>/<nome>.jpg), nunca uma URL livre:
--    assim ninguém aponta o avatar para um site de fora (rastreamento) nem para a pasta de outra pessoa.
-- 2. Bucket público "avatars": a foto é vista por quem conversa com a pessoa. Só JPEG de até 512 KB
--    (o app reduz a foto para 256x256 antes de enviar, ~20 KB).
-- 3. Cada pessoa só envia, troca e apaga arquivos na própria pasta.

-- ---------------------------------------------------------------- 1. coluna
alter table public.profiles add column if not exists avatar_path text;
alter table public.profiles drop constraint if exists profiles_avatar_path_formato;
alter table public.profiles add constraint profiles_avatar_path_formato
  check (avatar_path is null or avatar_path ~ ('^' || id::text || '/[a-z0-9]{1,40}\.jpg$'));

drop trigger if exists so_colunas_liberadas on public.profiles;
create trigger so_colunas_liberadas before update on public.profiles
  for each row execute function public.so_colunas_liberadas('display_name', 'primary_language', 'avatar_color', 'avatar_path', 'updated_at');

-- A lista de conversas passa a trazer a foto do contato (mudou o retorno: precisa recriar).
drop function if exists public.conversation_overview();
create function public.conversation_overview()
returns table (
  conversation_id uuid, other_id uuid, other_name text, other_username text,
  other_color text, other_photo text, other_language text,
  last_text text, last_at timestamptz, unread bigint
)
language sql stable security invoker set search_path = public as $$
  select c.id, p.id, p.display_name, p.username, p.avatar_color, p.avatar_path, p.primary_language,
         (select original_text from messages m where m.conversation_id = c.id order by created_at desc limit 1),
         c.last_message_at,
         (select count(*) from messages m
            where m.conversation_id = c.id and m.sender_id <> auth.uid() and m.created_at > me.last_read_at)
  from conversation_members me
  join conversations c on c.id = me.conversation_id
  join conversation_members other on other.conversation_id = c.id and other.user_id <> me.user_id
  join profiles p on p.id = other.user_id
  where me.user_id = auth.uid()
  order by c.last_message_at desc;
$$;
grant execute on function public.conversation_overview() to authenticated;

-- ---------------------------------------------------------------- 2. bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------- 3. quem pode mexer nos arquivos
drop policy if exists "avatars_ver_propria_pasta" on storage.objects;
create policy "avatars_ver_propria_pasta" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_enviar_propria_pasta" on storage.objects;
create policy "avatars_enviar_propria_pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
              and name ~ '^[0-9a-f-]{36}/[a-z0-9]{1,40}\.jpg$');

drop policy if exists "avatars_trocar_propria_pasta" on storage.objects;
create policy "avatars_trocar_propria_pasta" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_apagar_propria_pasta" on storage.objects;
create policy "avatars_apagar_propria_pasta" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
