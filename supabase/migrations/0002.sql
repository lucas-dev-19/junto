-- Junto — chamadas em grupo (até 4 pessoas por chamada).
-- Uma pessoa já na chamada convida amigos: o convite vira acesso à chamada (leitura, entrada e encerramento).
-- Idempotente: pode ser aplicada de novo sem erro.

create table if not exists public.call_invites (
  call_id uuid not null references public.calls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (call_id, user_id),
  check (user_id <> invited_by)
);
alter table public.call_invites enable row level security;

-- Funções auxiliares em security definer: evitam recursão entre as policies de calls e call_invites.
create or replace function public.is_call_member(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from calls where id = c and auth.uid() in (caller_id, callee_id))
      or exists (select 1 from call_invites where call_id = c and user_id = auth.uid());
$$;

create or replace function public.call_invite_count(c uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from call_invites where call_id = c;
$$;

-- Só chamadas ativas aceitam convidados; ninguém bloqueado por quem já está na chamada entra.
create or replace function public.call_invite_allowed(c uuid, invitee uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from calls k
    where k.id = c and k.status = 'active'
      and invitee not in (k.caller_id, k.callee_id)
      and not is_blocked_between(k.caller_id, invitee)
      and not is_blocked_between(k.callee_id, invitee)
  );
$$;

-- Passa a valer para convidados também.
drop policy if exists calls_select on public.calls;
-- A comparação direta é necessária: no INSERT ... RETURNING a função não enxerga a linha recém-criada.
create policy calls_select on public.calls for select to authenticated
  using (auth.uid() in (caller_id, callee_id) or public.is_call_member(id));
drop policy if exists calls_update on public.calls;
create policy calls_update on public.calls for update to authenticated
  using (public.is_call_member(id)) with check (public.is_call_member(id));

drop policy if exists call_participants_select on public.call_participants;
create policy call_participants_select on public.call_participants for select to authenticated
  using (public.is_call_member(call_id));
drop policy if exists call_participants_insert on public.call_participants;
create policy call_participants_insert on public.call_participants for insert to authenticated
  with check (user_id = auth.uid() and public.is_call_member(call_id));

drop policy if exists call_invites_select on public.call_invites;
create policy call_invites_select on public.call_invites for select to authenticated
  using (public.is_call_member(call_id));
drop policy if exists call_invites_insert on public.call_invites;
create policy call_invites_insert on public.call_invites for insert to authenticated
  with check (
    invited_by = auth.uid()
    and public.is_call_member(call_id)
    and public.are_friends(auth.uid(), user_id)
    and not public.is_blocked_between(auth.uid(), user_id)
    and public.call_invite_allowed(call_id, user_id)
    and public.call_invite_count(call_id) < 2
  );
drop policy if exists call_invites_delete on public.call_invites;
create policy call_invites_delete on public.call_invites for delete to authenticated
  using (user_id = auth.uid() or invited_by = auth.uid());

grant execute on function public.is_call_member(uuid), public.call_invite_count(uuid), public.call_invite_allowed(uuid, uuid) to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'call_invites') then
    alter publication supabase_realtime add table public.call_invites;
  end if;
end $$;
