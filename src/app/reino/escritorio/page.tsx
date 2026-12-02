import { carregarEstado } from "@/lib/reino/dados";
import { FormDono } from "@/components/reino/Formularios";
import { PaginaReino, Painel } from "@/components/reino/ui";

export default async function MeuEscritorio() {
  const { config } = await carregarEstado();
  return (
    <PaginaReino titulo="Meu Escritório" icone="escritorio" subtitulo="A ala exclusiva do dono, com vista para todo o Reino. Seu avatar fica no trono; na cena, use as setas ou WASD, ou clique no chão, para andar com ele.">
      <div className="grid gap-4 lg:grid-cols-2">
        <Painel titulo="Seu avatar"><FormDono nome={config.dono_nome} aparencia={config.dono_aparencia} /></Painel>
        <Painel titulo="Como andar pelo Reino">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>Clique na cena para ela receber o teclado.</li>
            <li>Setas ou WASD: anda pelo salão, pela escadaria, pelo escritório e pela Sala do Trono.</li>
            <li>Clique no chão: o avatar caminha até lá.</li>
            <li>Clique num funcionário: abre o resumo dele, com atalho para delegar um pedido.</li>
          </ul>
        </Painel>
      </div>
    </PaginaReino>
  );
}
