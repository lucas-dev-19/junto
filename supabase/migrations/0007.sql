-- Reino do Junto — fundação: configuração, departamentos, cargos, funcionários, Livro das Ocorrências,
-- audiências e consumo. Idempotente: pode ser aplicada de novo sem erro.
--
-- Acesso: o navegador nunca lê nem grava estas tabelas. Só o servidor do Junto, depois de conferir
-- que a pessoa logada é o dono do Reino, usa a chave de serviço. Por isso: RLS ligado, nenhuma policy,
-- e nenhum privilégio para anon e authenticated.

-- ---------------------------------------------------------------- configuração (uma linha só)
create table if not exists public.reino_config (
  id boolean primary key default true check (id),
  max_agentes_simultaneos integer not null default 2 check (max_agentes_simultaneos between 1 and 6),
  modo text not null default 'economico' check (modo in ('economico', 'equilibrado', 'especializado', 'offline')),
  dono_nome text not null default 'Dono do Reino' check (char_length(dono_nome) between 1 and 40),
  dono_aparencia jsonb not null default '{"pele":"#c9b8a0","roupa":"#0f1a13","detalhe":"#c9a24a","capuz":false,"chifres":false}',
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- departamentos e cargos
create table if not exists public.reino_departamentos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  nome text not null check (char_length(nome) between 1 and 60),
  descricao text not null default '' check (char_length(descricao) <= 500),
  ordem integer not null default 0,
  criado_em timestamptz not null default now()
);

create table if not exists public.reino_cargos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  nome text not null check (char_length(nome) between 1 and 60),
  descricao text not null default '' check (char_length(descricao) <= 1000),
  -- O tipo define como o personagem aparece na cena (acessório e silhueta).
  tipo text not null default 'outro' check (tipo in ('orquestrador', 'desenvolvedor', 'pesquisador', 'revisor', 'testador', 'outro')),
  departamento_id uuid references public.reino_departamentos(id) on delete set null,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- funcionários
-- A identidade pertence ao Reino; o motor de IA é só um campo que pode ser trocado.
create table if not exists public.reino_funcionarios (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  nome text not null check (char_length(nome) between 1 and 40),
  cargo_id uuid not null references public.reino_cargos(id) on delete restrict,
  departamento_id uuid references public.reino_departamentos(id) on delete set null,
  personalidade text not null default '' check (char_length(personalidade) <= 1000),
  descricao text not null default '' check (char_length(descricao) <= 1000),
  especialidades text[] not null default '{}',
  instrucoes text not null default '' check (char_length(instrucoes) <= 8000),
  aparencia jsonb not null,
  motor_provedor text not null default 'gemini' check (motor_provedor in ('gemini', 'claude-code', 'anthropic', 'openai', 'local')),
  motor_modelo text not null default 'gemini-3.5-flash-lite' check (char_length(motor_modelo) between 1 and 80),
  autonomia text not null default 'media' check (autonomia in ('baixa', 'media', 'alta')),
  limite_custo_mensal_usd numeric(10, 2) not null default 0 check (limite_custo_mensal_usd >= 0),
  -- Estado real. Só muda quando o sistema muda (tarefas e audiências chegam nas próximas fases).
  estado text not null default 'ocioso' check (estado in ('ocioso', 'trabalhando', 'aguardando', 'reuniao', 'erro', 'audiencia')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- Livro das Ocorrências (só inserção)
create table if not exists public.reino_ocorrencias (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  tipo text not null check (tipo ~ '^[a-z_]{2,40}$'),
  funcionario_id uuid references public.reino_funcionarios(id) on delete restrict,
  tarefa_id uuid,
  arquivos text[] not null default '{}',
  resultado text check (resultado in ('sucesso', 'falha', 'bloqueado', 'pendente', 'info')),
  mensagem text not null check (char_length(mensagem) between 1 and 2000),
  operacao_id uuid,
  dados jsonb not null default '{}'
);
create index if not exists reino_ocorrencias_quando_idx on public.reino_ocorrencias (quando desc);
create index if not exists reino_ocorrencias_funcionario_idx on public.reino_ocorrencias (funcionario_id, quando desc);
create index if not exists reino_ocorrencias_tipo_idx on public.reino_ocorrencias (tipo, quando desc);

create or replace function public.reino_ocorrencias_imutavel() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'livro_imutavel: o Livro das Ocorrências não pode ser alterado nem apagado' using errcode = '42501';
end $$;
drop trigger if exists reino_ocorrencias_imutavel on public.reino_ocorrencias;
create trigger reino_ocorrencias_imutavel before update or delete on public.reino_ocorrencias
  for each row execute function public.reino_ocorrencias_imutavel();

-- ---------------------------------------------------------------- audiências (decisões humanas)
create table if not exists public.reino_audiencias (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.reino_funcionarios(id) on delete restrict,
  assunto text not null check (char_length(assunto) between 1 and 200),
  motivo text not null default '' check (char_length(motivo) <= 2000),
  opcoes jsonb not null default '[]',
  riscos text not null default '' check (char_length(riscos) <= 2000),
  recomendacao text not null default '' check (char_length(recomendacao) <= 2000),
  status text not null default 'pendente' check (status in ('pendente', 'aprovada', 'rejeitada', 'mais_informacoes', 'cancelada')),
  comentario_decisao text check (char_length(comentario_decisao) <= 2000),
  criada_em timestamptz not null default now(),
  decidida_em timestamptz
);
create index if not exists reino_audiencias_status_idx on public.reino_audiencias (status, criada_em);

-- ---------------------------------------------------------------- consumo (Tesouraria)
create table if not exists public.reino_consumo (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  funcionario_id uuid references public.reino_funcionarios(id) on delete restrict,
  provedor text not null check (char_length(provedor) between 1 and 40),
  modelo text not null check (char_length(modelo) between 1 and 80),
  chamadas integer not null default 1 check (chamadas >= 0),
  tokens_entrada bigint not null default 0 check (tokens_entrada >= 0),
  tokens_saida bigint not null default 0 check (tokens_saida >= 0),
  custo_estimado_usd numeric(12, 6) not null default 0 check (custo_estimado_usd >= 0),
  estimado boolean not null default true,
  fonte_preco text check (char_length(fonte_preco) <= 300)
);
create index if not exists reino_consumo_quando_idx on public.reino_consumo (quando desc);

-- ---------------------------------------------------------------- pedidos (trabalho delegado pelo dono)
-- aguardando_motor: o motor do funcionário ainda não está ligado (o de código chega com os trabalhadores no GitHub Actions).
create table if not exists public.reino_pedidos (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.reino_funcionarios(id) on delete restrict,
  titulo text not null check (char_length(titulo) between 1 and 140),
  descricao text not null check (char_length(descricao) between 1 and 8000),
  status text not null default 'na_fila' check (status in ('na_fila', 'em_andamento', 'concluido', 'falhou', 'cancelado', 'aguardando_motor')),
  resposta text check (char_length(resposta) <= 30000),
  erro text check (char_length(erro) <= 500),
  motor_provedor text,
  motor_modelo text,
  criado_em timestamptz not null default now(),
  iniciado_em timestamptz,
  concluido_em timestamptz
);
create index if not exists reino_pedidos_criado_idx on public.reino_pedidos (criado_em desc);
create index if not exists reino_pedidos_funcionario_idx on public.reino_pedidos (funcionario_id, criado_em desc);

-- ---------------------------------------------------------------- acesso: só o servidor
alter table public.reino_config enable row level security;
alter table public.reino_departamentos enable row level security;
alter table public.reino_cargos enable row level security;
alter table public.reino_funcionarios enable row level security;
alter table public.reino_ocorrencias enable row level security;
alter table public.reino_audiencias enable row level security;
alter table public.reino_consumo enable row level security;
alter table public.reino_pedidos enable row level security;

do $$
declare t text;
begin
  foreach t in array array['reino_config', 'reino_departamentos', 'reino_cargos', 'reino_funcionarios',
                           'reino_ocorrencias', 'reino_audiencias', 'reino_consumo', 'reino_pedidos'] loop
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on public.%I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on public.%I from authenticated', t); end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- fundação (configuração real, não exemplo)
with nova as (
  insert into public.reino_config (id) values (true) on conflict (id) do nothing returning id
)
insert into public.reino_ocorrencias (tipo, resultado, mensagem)
select 'reino_fundado', 'info', 'O Reino do Junto foi fundado.' from nova;

insert into public.reino_departamentos (slug, nome, descricao, ordem) values
  ('comando', 'Comando', 'Coordena a equipe, divide os pedidos e consolida os resultados.', 1),
  ('forja', 'Forja', 'Desenvolvimento: implementa funcionalidades e corrige erros.', 2),
  ('biblioteca', 'Biblioteca', 'Pesquisa: investiga tecnologias, documentações e alternativas.', 3),
  ('camara-de-revisao', 'Câmara de Revisão', 'Revisão: analisa alterações, qualidade e segurança.', 4),
  ('arena-de-testes', 'Arena de Testes', 'Testes: executa testes, encontra regressões e produz relatórios.', 5)
on conflict (slug) do nothing;

insert into public.reino_cargos (slug, nome, descricao, tipo, departamento_id)
select c.slug, c.nome, c.descricao, c.tipo, d.id
from (values
  ('orquestrador', 'Orquestrador', 'Recebe os pedidos do dono, divide em tarefas, distribui o trabalho, controla prioridades e dependências e consolida os resultados.', 'orquestrador', 'comando'),
  ('desenvolvedor', 'Desenvolvedor', 'Implementa funcionalidades, corrige erros, cria componentes e trabalha só nas branches autorizadas.', 'desenvolvedor', 'forja'),
  ('pesquisador', 'Pesquisador', 'Investiga tecnologias, documentações, alternativas de arquitetura, APIs e soluções.', 'pesquisador', 'biblioteca'),
  ('revisor', 'Revisor', 'Analisa alterações, encontra falhas, verifica qualidade e segurança e sugere melhorias.', 'revisor', 'camara-de-revisao'),
  ('testador', 'Testador', 'Executa testes, encontra regressões, verifica comportamentos e produz relatórios.', 'testador', 'arena-de-testes')
) as c(slug, nome, descricao, tipo, dep)
join public.reino_departamentos d on d.slug = c.dep
on conflict (slug) do nothing;

with novos as (
  insert into public.reino_funcionarios (slug, nome, cargo_id, departamento_id, personalidade, descricao, especialidades, aparencia, motor_provedor, motor_modelo)
  select f.slug, f.nome, c.id, c.departamento_id, f.personalidade, f.descricao, f.especialidades, f.aparencia::jsonb, f.provedor, f.modelo
  from (values
    ('morpheus', 'Morpheus', 'orquestrador', 'Calmo, metódico e exigente. Fala pouco e decide com base em evidências.',
     'Coordena a equipe e responde diretamente ao dono.', array['planejamento', 'priorização', 'consolidação'],
     '{"pele":"#b9a48c","roupa":"#4a1010","detalhe":"#c9a24a","capuz":true,"chifres":false}', 'gemini', 'gemini-3.5-flash-lite'),
    ('hefesto', 'Hefesto', 'desenvolvedor', 'Prático e incansável. Prefere mudanças pequenas e testadas.',
     'Constrói e conserta o que o Reino precisa.', array['Next.js', 'TypeScript', 'Supabase'],
     '{"pele":"#8f7a66","roupa":"#1d2b22","detalhe":"#3dff7a","capuz":false,"chifres":true}', 'claude-code', 'assinatura do Lucas'),
    ('sibila', 'Sibila', 'pesquisador', 'Curiosa e cuidadosa. Sempre cita a fonte.',
     'Investiga antes que alguém construa.', array['documentação', 'APIs', 'custos'],
     '{"pele":"#d9c7b0","roupa":"#23302a","detalhe":"#e8c36a","capuz":true,"chifres":false}', 'gemini', 'gemini-3.5-flash-lite'),
    ('tome', 'Tomé', 'revisor', 'Desconfiado por princípio. Só acredita depois de ver.',
     'Não deixa passar nada sem prova.', array['segurança', 'qualidade', 'RLS'],
     '{"pele":"#c4b49c","roupa":"#2a2a2a","detalhe":"#e9e4d4","capuz":false,"chifres":false}', 'gemini', 'gemini-3.5-flash-lite'),
    ('talos', 'Talos', 'testador', 'Implacável e paciente. Repete até quebrar ou provar que não quebra.',
     'Guarda a porta: nada passa sem teste.', array['vitest', 'pglite', 'regressões'],
     '{"pele":"#6e7a73","roupa":"#3a2a1a","detalhe":"#5fd6c8","capuz":false,"chifres":true}', 'claude-code', 'assinatura do Lucas')
  ) as f(slug, nome, cargo, personalidade, descricao, especialidades, aparencia, provedor, modelo)
  join public.reino_cargos c on c.slug = f.cargo
  on conflict (slug) do nothing
  returning id, nome
)
insert into public.reino_ocorrencias (tipo, funcionario_id, resultado, mensagem)
select 'funcionario_admitido', id, 'info', nome || ' entrou para o Reino.' from novos;
