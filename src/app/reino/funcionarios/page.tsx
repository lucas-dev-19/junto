import Link from "next/link";
import { carregarEstado } from "@/lib/reino/dados";
import { MOTORES_LIGADOS, NOME_ESTADO, NOME_MOTOR } from "@/lib/reino/formato";
import { PaginaReino, Selo } from "@/components/reino/ui";

export default async function Funcionarios() {
  const { funcionarios } = await carregarEstado();
  return (
    <PaginaReino titulo="Funcionários" icone="funcionarios" subtitulo="A identidade de cada funcionário pertence ao Reino. O motor de IA pode ser trocado sem perder nome, cargo, personalidade e histórico.">
      <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {funcionarios.map((f) => (
          <li key={f.id}>
            <Link href={`/reino/funcionarios/${f.slug}`} className="block h-full rounded border border-[var(--r-borda)] bg-[#030805] p-4 transition-colors hover:border-[var(--r-borda-viva)]">
              <div className="flex items-center gap-3">
                <span className="h-10 w-10 shrink-0 rounded-full border-2" style={{ background: f.aparencia.roupa, borderColor: f.aparencia.detalhe }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="reino-titulo block text-xl text-[#f1e7cf]">{f.nome}</span>
                  <span className="block text-sm text-[var(--r-texto-suave)]">{f.cargo.nome}{f.departamento ? ` · ${f.departamento.nome}` : ""}</span>
                </span>
                <Selo valor={f.estado} rotulo={NOME_ESTADO[f.estado]} />
              </div>
              <p className="mt-3 line-clamp-2 text-sm">{f.personalidade}</p>
              <p className="mt-2 text-xs text-[var(--r-texto-suave)]">
                Motor: {NOME_MOTOR[f.motor_provedor] ?? f.motor_provedor}{MOTORES_LIGADOS.has(f.motor_provedor) ? "" : " · ainda não ligado"}
              </p>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-[var(--r-texto-suave)]">Criar, editar e arquivar funcionários chega na próxima fase. Os cinco atuais foram criados na fundação do Reino.</p>
    </PaginaReino>
  );
}
