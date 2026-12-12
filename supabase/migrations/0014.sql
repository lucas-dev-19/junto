-- Junto — segurança (12/12/2026): funções de gatilho fechadas para quem está logado. Idempotente.
-- Funções que só existem para gatilhos (trigger e event_trigger) não precisam de EXECUTE para disparar:
-- o Postgres não confere essa permissão quando o gatilho roda. Tirar o acesso só impede chamá-las pela API
-- (/rest/v1/rpc), o que nunca é necessário, e limpa os avisos do assistente de segurança do Supabase.
-- Vale para as que existirem quando a migration rodar (inclui rls_auto_enable, criada pelo próprio Supabase).
do $$ declare f record; begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and pg_get_function_result(p.oid) in ('trigger', 'event_trigger')
  loop
    execute format('revoke execute on function %s from public', f.assinatura);
    execute format('revoke execute on function %s from authenticated', f.assinatura);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke execute on function %s from anon', f.assinatura);
    end if;
  end loop;
end $$;
