-- Junto — canal da chamada privado. Idempotente: pode ser aplicada de novo sem erro.
--
-- A sinalização da chamada (ofertas, respostas e candidatos ICE, que contêm endereços IP) e a presença
-- passam pelo canal Realtime `call:<id da chamada>`. Antes ele era público: quem soubesse o ID entrava,
-- lia tudo e podia mandar mensagens se passando por outra pessoa. Agora o app abre o canal como privado,
-- e só quem faz parte da chamada (quem ligou, quem atendeu e os convidados) recebe e envia.

create or replace function public.pode_usar_canal_da_chamada(topico text) returns boolean
language sql stable security definer set search_path = public as $$
  -- CASE garante que o texto só vira uuid depois de passar pelo formato.
  select case
    when topico ~ '^call:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.is_call_member(substr(topico, 6)::uuid)
    else false
  end;
$$;
grant execute on function public.pode_usar_canal_da_chamada(text) to authenticated;

-- realtime.messages só existe no Supabase (no Postgres dos testes ela não existe).
do $$ begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists chamada_recebe on realtime.messages';
    execute $p$
      create policy chamada_recebe on realtime.messages for select to authenticated
        using (extension in ('broadcast', 'presence') and public.pode_usar_canal_da_chamada((select realtime.topic())))
    $p$;
    execute 'drop policy if exists chamada_envia on realtime.messages';
    execute $p$
      create policy chamada_envia on realtime.messages for insert to authenticated
        with check (extension in ('broadcast', 'presence') and public.pode_usar_canal_da_chamada((select realtime.topic())))
    $p$;
  end if;
end $$;
