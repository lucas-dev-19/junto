-- Reino do Junto — todos os funcionários com motor ligado.
-- O motor Claude Code depende dos trabalhadores no GitHub Actions, que ainda não existem. Até lá, quem usava
-- esse motor passa para o Gemini (gratuito); a identidade, as instruções e o histórico continuam os mesmos.
-- Os pedidos que estavam guardados esperando motor voltam para a fila e são executados pelo Reino.
-- Idempotente: pode ser aplicada de novo sem erro.

with trocados as (
  update public.reino_funcionarios
     set motor_provedor = 'gemini', motor_modelo = 'gemini-3.5-flash-lite', atualizado_em = now()
   where motor_provedor = 'claude-code'
  returning id, nome
)
insert into public.reino_ocorrencias (tipo, funcionario_id, resultado, mensagem)
select 'motor_trocado', id, 'info', nome || ' passou a usar o Gemini enquanto o motor Claude Code não é ligado.' from trocados;

with devolvidos as (
  update public.reino_pedidos
     set status = 'na_fila', erro = null, iniciado_em = null, concluido_em = null
   where status = 'aguardando_motor'
  returning funcionario_id, titulo
)
insert into public.reino_ocorrencias (tipo, funcionario_id, resultado, mensagem)
select 'pedido_devolvido_a_fila', funcionario_id, 'pendente', '"' || titulo || '" voltou para a fila: o motor agora está ligado.' from devolvidos;
