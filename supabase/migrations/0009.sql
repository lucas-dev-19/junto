-- Reino do Junto — funcionários alteram o código.
-- Cada pedido pode gerar um conjunto de alterações de arquivos. O workflow "Funcionários" (GitHub Actions)
-- pega as pendentes, aplica numa branch de trabalho, roda typecheck, testes e build e, se passar,
-- integra na branch da semana. Fechada para o navegador, como o resto do Reino.
-- Idempotente: pode ser aplicada de novo sem erro.

create table if not exists public.reino_alteracoes (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid references public.reino_pedidos(id) on delete restrict,
  funcionario_id uuid not null references public.reino_funcionarios(id) on delete restrict,
  titulo text not null check (char_length(titulo) between 1 and 140),
  branch_base text not null check (branch_base ~ '^s[1-5]_[a-z]+$'),
  -- [{ "caminho": "src/x.ts", "conteudo": "..." }]; conteudo null = apagar o arquivo
  arquivos jsonb not null default '[]' check (jsonb_typeof(arquivos) = 'array'),
  status text not null default 'pendente' check (status in ('pendente', 'aplicando', 'integrada', 'falhou')),
  branch text,
  pr_url text,
  resultado text check (char_length(resultado) <= 4000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists reino_alteracoes_status_idx on public.reino_alteracoes (status, criado_em);
create index if not exists reino_alteracoes_pedido_idx on public.reino_alteracoes (pedido_id);

alter table public.reino_alteracoes enable row level security;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on public.reino_alteracoes from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke all on public.reino_alteracoes from authenticated; end if;
end $$;
