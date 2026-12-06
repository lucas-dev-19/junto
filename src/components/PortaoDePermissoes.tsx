"use client";
import { useEffect, useState } from "react";
import { precisaPedirPermissoes } from "@/lib/permissoes";
import { LogoMark } from "./Logo";
import { PedidoDePermissoes } from "./PedidoDePermissoes";

/**
 * Cobre o app com o pedido de permissões quando este aparelho ainda não permitiu (ou o navegador bloqueou o microfone).
 * O aceite da política já foi conferido no servidor ((app)/layout.tsx); aqui é só o aparelho.
 */
export function PortaoDePermissoes() {
  const [mostrar, setMostrar] = useState(false);
  useEffect(() => { void precisaPedirPermissoes().then(setMostrar); }, []);
  if (!mostrar) return null;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="titulo-permissoes" className="fixed inset-0 z-[60] overflow-y-auto bg-fundo">
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center p-6">
        <LogoMark size={44} />
        <h1 id="titulo-permissoes" className="mt-4 text-3xl font-extrabold">Antes de começar</h1>
        <p className="mb-5 mt-1 text-tinta-suave">O Junto precisa da sua permissão para:</p>
        <PedidoDePermissoes precisaAceite={false} onPronto={() => setMostrar(false)} />
      </div>
    </div>
  );
}
