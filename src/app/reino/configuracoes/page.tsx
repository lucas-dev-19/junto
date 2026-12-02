import { carregarEstado } from "@/lib/reino/dados";
import { dataHora } from "@/lib/reino/formato";
import { FormConfig } from "@/components/reino/Formularios";
import { PaginaReino, Painel } from "@/components/reino/ui";

export default async function Configuracoes() {
  const { config } = await carregarEstado();
  return (
    <PaginaReino titulo="Configurações" icone="config" subtitulo={`Regras de funcionamento do Reino. Última alteração: ${dataHora(config.atualizado_em)}.`}>
      <div className="grid gap-4 lg:grid-cols-2">
        <Painel titulo="Equipe"><FormConfig max={config.max_agentes_simultaneos} modo={config.modo} /></Painel>
        <Painel titulo="Regras que não mudam por aqui">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>Nenhum funcionário publica no site: publicar exige a sua aprovação na main.</li>
            <li>Nenhum serviço pago é ligado sem você pedir.</li>
            <li>Chaves e senhas nunca aparecem no Reino nem no Livro.</li>
            <li>Só você entra no Reino. Para qualquer outra pessoa, este endereço não existe.</li>
          </ul>
        </Painel>
      </div>
    </PaginaReino>
  );
}
