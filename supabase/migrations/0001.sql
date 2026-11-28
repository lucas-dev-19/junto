-- Junto 1.0 — esquema inicial
-- Requer Supabase (schema auth, função auth.uid(), publicação supabase_realtime).


-- ---------------------------------------------------------------- perfis
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  primary_language text not null default 'pt' check (primary_language in ('pt','es','en','fr','de','it')),
  avatar_color text not null default '#8263DC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- amizades
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
create unique index friendships_pair_uq
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

-- ---------------------------------------------------------------- bloqueio, denúncia, convites
create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid,
  reason text not null check (reason in ('spam','harassment','inappropriate','impersonation','other')),
  details text check (char_length(details) <= 1000),
  created_at timestamptz not null default now()
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 18),
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days')
);

-- ---------------------------------------------------------------- conversas
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members(user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  original_text text not null check (char_length(original_text) between 1 and 4000),
  original_language text not null,
  created_at timestamptz not null default now()
);
create index messages_conv_created_idx on public.messages(conversation_id, created_at);

-- A tradução vive em tabela própria: o original nunca é sobrescrito.
create table public.message_translations (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  target_language text not null,
  translated_text text,
  status text not null default 'ok' check (status in ('ok','failed')),
  provider text not null,
  created_at timestamptz not null default now(),
  unique (message_id, target_language)
);

-- ---------------------------------------------------------------- chamadas
create table public.calls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  caller_id uuid not null references public.profiles(id) on delete cascade,
  callee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'ringing' check (status in ('ringing','active','ended','declined','missed')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  check (caller_id <> callee_id)
);

create table public.call_participants (
  call_id uuid not null references public.calls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (call_id, user_id)
);

-- ---------------------------------------------------------------- funções auxiliares
create or replace function public.is_member(conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members where conversation_id = conv and user_id = auth.uid());
$$;

create or replace function public.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

create or replace function public.conversation_has_blocked_pair(conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from conversation_members m1
    join conversation_members m2 on m1.conversation_id = m2.conversation_id and m1.user_id <> m2.user_id
    where m1.conversation_id = conv and is_blocked_between(m1.user_id, m2.user_id)
  );
$$;

-- Cria (ou devolve) a conversa 1:1 entre amigos.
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
  where m1.user_id = me and m2.user_id = other
  limit 1;

  if conv is null then
    insert into conversations default values returning id into conv;
    insert into conversation_members (conversation_id, user_id) values (conv, me), (conv, other);
  end if;
  return conv;
end $$;

-- Aceita um convite por link: cria amizade já aceita.
create or replace function public.accept_invite(invite_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); inv invites;
begin
  if me is null then raise exception 'not authenticated'; end if;
  select * into inv from invites where code = invite_code and expires_at > now();
  if not found then raise exception 'invalid invite'; end if;
  if inv.inviter_id = me then raise exception 'own invite'; end if;
  if is_blocked_between(me, inv.inviter_id) then raise exception 'blocked'; end if;

  insert into friendships (requester_id, addressee_id, status)
  values (inv.inviter_id, me, 'accepted')
  on conflict (least(requester_id, addressee_id), greatest(requester_id, addressee_id))
  do update set status = 'accepted', updated_at = now();
  return inv.inviter_id;
end $$;

-- Resumo para a sidebar: contato, última mensagem e não lidas.
create or replace function public.conversation_overview()
returns table (
  conversation_id uuid, other_id uuid, other_name text, other_username text,
  other_color text, other_language text,
  last_text text, last_at timestamptz, unread bigint
)
language sql stable security invoker set search_path = public as $$
  select c.id, p.id, p.display_name, p.username, p.avatar_color, p.primary_language,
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

-- ---------------------------------------------------------------- gatilhos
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
  if lang not in ('pt','es','en','fr','de','it') then lang := 'pt'; end if;
  insert into profiles (id, username, display_name, primary_language)
  values (new.id, uname, left(coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), uname), 60), lang);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_conversation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end $$;

create trigger on_message_inserted after insert on public.messages
  for each row execute function public.touch_conversation();

-- ---------------------------------------------------------------- RLS
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.invites enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_translations enable row level security;
alter table public.calls enable row level security;
alter table public.call_participants enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (not public.is_blocked_between(auth.uid(), id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy friendships_select on public.friendships for select to authenticated
  using (auth.uid() in (requester_id, addressee_id));
create policy friendships_insert on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending' and not public.is_blocked_between(requester_id, addressee_id));
create policy friendships_update on public.friendships for update to authenticated
  using (addressee_id = auth.uid() and status = 'pending')
  with check (addressee_id = auth.uid() and status in ('accepted','declined'));
create policy friendships_delete on public.friendships for delete to authenticated
  using (auth.uid() in (requester_id, addressee_id));

create policy blocks_select on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy blocks_insert on public.blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy blocks_delete on public.blocks for delete to authenticated using (blocker_id = auth.uid());

create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy reports_select on public.reports for select to authenticated using (reporter_id = auth.uid());

create policy invites_select on public.invites for select to authenticated using (inviter_id = auth.uid());
create policy invites_insert on public.invites for insert to authenticated with check (inviter_id = auth.uid());
create policy invites_delete on public.invites for delete to authenticated using (inviter_id = auth.uid());

create policy conversations_select on public.conversations for select to authenticated using (public.is_member(id));
create policy members_select on public.conversation_members for select to authenticated using (public.is_member(conversation_id));
create policy members_update on public.conversation_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy messages_select on public.messages for select to authenticated using (public.is_member(conversation_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_member(conversation_id) and not public.conversation_has_blocked_pair(conversation_id));

-- Traduções: leitura por membros; escrita só via service role (sem policy de insert).
create policy translations_select on public.message_translations for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and public.is_member(m.conversation_id)));

create policy calls_select on public.calls for select to authenticated using (auth.uid() in (caller_id, callee_id));
create policy calls_insert on public.calls for insert to authenticated
  with check (caller_id = auth.uid() and status = 'ringing' and public.is_member(conversation_id)
              and public.are_friends(caller_id, callee_id) and not public.is_blocked_between(caller_id, callee_id));
create policy calls_update on public.calls for update to authenticated
  using (auth.uid() in (caller_id, callee_id)) with check (auth.uid() in (caller_id, callee_id));

create policy call_participants_select on public.call_participants for select to authenticated
  using (exists (select 1 from public.calls c where c.id = call_id and auth.uid() in (c.caller_id, c.callee_id)));
create policy call_participants_insert on public.call_participants for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.calls c where c.id = call_id and auth.uid() in (c.caller_id, c.callee_id)));
create policy call_participants_update on public.call_participants for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant execute on function public.start_conversation(uuid), public.accept_invite(text), public.conversation_overview() to authenticated;

-- ---------------------------------------------------------------- Realtime
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.message_translations,
      public.friendships, public.calls, public.conversation_members;
  end if;
end $$;
