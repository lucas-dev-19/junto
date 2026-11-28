-- Junto — preparo para muitos usuários: índices, limite de uso durável (vale para todas as instâncias do servidor)
-- e proteção contra abuso direto no banco. Idempotente: pode ser aplicada de novo sem erro.

-- ---------------------------------------------------------------- índices (consultas quentes)
create index if not exists messages_sender_created_idx on public.messages (sender_id, created_at desc);
create index if not exists calls_callee_status_idx on public.calls (callee_id, status, created_at desc);
create index if not exists calls_caller_created_idx on public.calls (caller_id, created_at desc);
create index if not exists calls_conversation_idx on public.calls (conversation_id);
create index if not exists call_invites_user_idx on public.call_invites (user_id);
create index if not exists call_invites_inviter_idx on public.call_invites (invited_by, created_at desc);
create index if not exists friendships_addressee_idx on public.friendships (addressee_id, status);
create index if not exists friendships_requester_idx on public.friendships (requester_id, created_at desc);

-- ---------------------------------------------------------------- limite de uso durável
-- O limitador em memória do servidor vale por instância; em produção há várias. Este vale para todas.
create table if not exists public.rate_limit_hits (
  user_id uuid not null,
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (user_id, bucket, window_start)
);
alter table public.rate_limit_hits enable row level security; -- sem policies: só a função abaixo mexe aqui

create or replace function public.rate_limit_hit(p_bucket text, p_limit integer, p_window_seconds integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); ws timestamptz; h integer; win integer := greatest(1, least(coalesce(p_window_seconds, 60), 3600));
begin
  if uid is null or p_bucket is null or char_length(p_bucket) > 60 or coalesce(p_limit, 0) < 1 then
    return jsonb_build_object('ok', false, 'remaining', 0, 'retry_after', win);
  end if;
  ws := to_timestamp(floor(extract(epoch from now()) / win) * win);
  insert into rate_limit_hits (user_id, bucket, window_start, hits) values (uid, p_bucket, ws, 1)
    on conflict (user_id, bucket, window_start) do update set hits = rate_limit_hits.hits + 1
    returning hits into h;
  if random() < 0.01 then delete from rate_limit_hits where window_start < now() - interval '1 day'; end if; -- limpeza oportunista
  return jsonb_build_object('ok', h <= p_limit, 'remaining', greatest(p_limit - h, 0),
    'retry_after', greatest(1, ceil(extract(epoch from (ws + make_interval(secs => win) - now())))::integer));
end $$;
grant execute on function public.rate_limit_hit(text, integer, integer) to authenticated;

-- ---------------------------------------------------------------- proteção contra abuso (script, bot, loop com defeito)
create or replace function public.guard_messages_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from messages where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'rate_limited: muitas mensagens em pouco tempo' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists guard_messages_rate on public.messages;
create trigger guard_messages_rate before insert on public.messages for each row execute function public.guard_messages_rate();

create or replace function public.guard_calls_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from calls where caller_id = new.caller_id and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'rate_limited: muitas chamadas em pouco tempo' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists guard_calls_rate on public.calls;
create trigger guard_calls_rate before insert on public.calls for each row execute function public.guard_calls_rate();

create or replace function public.guard_friendships_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from friendships where requester_id = new.requester_id and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'rate_limited: muitos pedidos de amizade em pouco tempo' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists guard_friendships_rate on public.friendships;
create trigger guard_friendships_rate before insert on public.friendships for each row execute function public.guard_friendships_rate();

create or replace function public.guard_call_invites_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from call_invites where invited_by = new.invited_by and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'rate_limited: muitos convites em pouco tempo' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists guard_call_invites_rate on public.call_invites;
create trigger guard_call_invites_rate before insert on public.call_invites for each row execute function public.guard_call_invites_rate();
