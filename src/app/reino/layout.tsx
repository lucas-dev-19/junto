import type { Metadata, Viewport } from "next";
import { EB_Garamond } from "next/font/google";
import { exigirDono } from "@/lib/reino/acesso";
import { after } from "next/server";
import { carregarEstado, pedidosParados } from "@/lib/reino/dados";
import { executarPedido } from "@/lib/reino/motor";
import { branchDaSemana, proximaConsolidacao } from "@/lib/reino/semana";
import { ReinoShell } from "@/components/reino/ReinoShell";
import "./reino.css";

const garamond = EB_Garamond({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--fonte-reino" });

export const metadata: Metadata = { title: "Reino do Junto", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#030604" };
export const dynamic = "force-dynamic";

export default async function ReinoLayout({ children }: { children: React.ReactNode }) {
  await exigirDono();
  const estado = await carregarEstado();
  // Garante que nenhum pedido fique parado na fila: o Reino retoma a cada atualização da tela.
  for (const id of await pedidosParados()) after(() => executarPedido(id));
  const agora = new Date();
  return (
    <div className={`${garamond.variable} reino`}>
      <ReinoShell
        funcionarios={estado.funcionarios.map((f) => ({
          id: f.id, slug: f.slug, nome: f.nome, cargo: f.cargo.tipo, cargoNome: f.cargo.nome, estado: f.estado, aparencia: f.aparencia,
        }))}
        dono={{ nome: estado.config.dono_nome, aparencia: estado.config.dono_aparencia }}
        cabecalho={{
          ativos: estado.funcionarios.filter((f) => f.estado !== "ocioso" && f.estado !== "erro").length,
          total: estado.funcionarios.length,
          comErro: estado.funcionarios.filter((f) => f.estado === "erro").length,
          consumoHojeUsd: estado.consumo.hojeUsd,
          tokensHoje: estado.consumo.tokensHoje,
          serie7d: estado.consumo.serie7d,
          semana: branchDaSemana(agora),
          consolidacao: proximaConsolidacao(agora).toISOString(),
          pedidosAtivos: estado.pedidosAtivos,
        }}
      >
        {children}
      </ReinoShell>
    </div>
  );
}
