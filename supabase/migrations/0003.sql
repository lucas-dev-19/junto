-- Junto — adiciona o japonês (ja) aos idiomas aceitos no perfil.
-- Idempotente: pode ser aplicada de novo sem erro.
alter table public.profiles drop constraint if exists profiles_primary_language_check;
alter table public.profiles add constraint profiles_primary_language_check
  check (primary_language in ('pt','es','en','fr','de','it','ja'));

-- A função que cria o perfil no cadastro também valida o idioma: sem isto, quem se cadastra em japonês viraria português.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare uname text; lang text;
begin
  uname := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)), '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(uname) < 3 then uname := 'user' || substr(replace(new.id::text, '-', ''), 1, 8); end if;
  uname := left(uname, 24);
  if exists (select 1 from profiles where username = uname) then
    uname := left(uname, 15) || '_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  lang := coalesce(new.raw_user_meta_data->>'primary_language', 'pt');
  if lang not in ('pt','es','en','fr','de','it','ja') then lang := 'pt'; end if;
  insert into profiles (id, username, display_name, primary_language)
  values (new.id, uname, left(coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), uname), 60), lang);
  return new;
end $$;
