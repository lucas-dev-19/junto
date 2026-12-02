"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import CenaReino from "@/components/reino/cena/CenaReino";
import { APARENCIA_PADRAO_DONO, ESTADOS, type EstadoFuncionario, type Foco, type FuncionarioNaCena } from "@/components/reino/cena/tipos";

// Dados de EXEMPLO, só para ver todos os estados na prévia de desenvolvimento. Nunca aparecem no Reino de verdade.
const EXEMPLO: FuncionarioNaCena[] = [
  { id: "morpheus", nome: "Morpheus", cargo: "orquestrador", estado: "reuniao", aparencia: { pele: "#b9a48c", roupa: "#5a1414", detalhe: "#c9a24a", capuz: true, chifres: false } },
  { id: "hefesto", nome: "Hefesto", cargo: "desenvolvedor", estado: "trabalhando", aparencia: { pele: "#8f7a66", roupa: "#1d2b22", detalhe: "#3dff7a", capuz: false, chifres: true } },
  { id: "sibila", nome: "Sibila", cargo: "pesquisador", estado: "ocioso", aparencia: { pele: "#d9c7b0", roupa: "#23302a", detalhe: "#e8c36a", capuz: true, chifres: false } },
  { id: "tome", nome: "Tomé", cargo: "revisor", estado: "audiencia", aparencia: { pele: "#c4b49c", roupa: "#2a2a2a", detalhe: "#e9e4d4", capuz: false, chifres: false } },
  { id: "talos", nome: "Talos", cargo: "testador", estado: "erro", aparencia: { pele: "#6e7a73", roupa: "#3a2a1a", detalhe: "#5fd6c8", capuz: false, chifres: true } },
  { id: "extra", nome: "Ajudante", cargo: "outro", estado: "aguardando", aparencia: { pele: "#a89580", roupa: "#16201a", detalhe: "#9bb0a2", capuz: true, chifres: false } },
];

export function CenaDeTeste() {
  const params = useSearchParams();
  const todos = params.get("estado");
  const foco = (params.get("foco") ?? "geral") as Foco;
  const funcionarios = todos && (ESTADOS as readonly string[]).includes(todos)
    ? EXEMPLO.map((f) => ({ ...f, estado: todos as EstadoFuncionario }))
    : EXEMPLO;
  const [selecionado, setSelecionado] = useState<string | null>(null);
  return (
    <main style={{ position: "fixed", inset: 0, background: "#000" }}>
      <CenaReino
        className="absolute inset-0"
        funcionarios={funcionarios}
        dono={{ nome: "Dono", aparencia: APARENCIA_PADRAO_DONO }}
        foco={foco}
        selecionado={selecionado}
        onSelecionar={setSelecionado}
      />
      <p style={{ position: "fixed", right: 8, bottom: 6, font: "12px monospace", color: "#7a8f80", pointerEvents: "none" }}>
        Prévia de desenvolvimento · dados de exemplo{selecionado ? ` · selecionado: ${selecionado}` : ""}
      </p>
    </main>
  );
}
