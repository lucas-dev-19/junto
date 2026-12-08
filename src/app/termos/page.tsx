import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { openGraph } from "@/lib/site";

const DESCRICAO = "As regras para usar o Junto: idade mínima, conduta, tradução por inteligência artificial e exclusão da conta.";
export const metadata: Metadata = {
  title: "Termos de uso",
  description: DESCRICAO,
  robots: { index: true, follow: true },
  alternates: { canonical: "/termos" },
  openGraph: openGraph({ title: "Termos de uso | Junto", description: DESCRICAO, url: "/termos" }),
};

/** Data desta versão dos termos. Mudou algo relevante? Atualize o texto e a data. */
const VERSAO_TERMOS = "07/12/2026";

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <section className="space-y-2"><h2 className="text-xl font-extrabold">{titulo}</h2>{children}</section>;
}

/** Termos de uso: curtos e sem juridiquês. Só regras que o Junto realmente aplica. */
export default function TermosPage() {
  return (
    <main className="min-h-screen px-5 py-8">
      <article className="mx-auto max-w-2xl space-y-7 rounded-3xl bg-cartao p-6 leading-relaxed ring-1 ring-marca/10 md:p-10 [&_li]:ml-5 [&_li]:list-disc [&_p]:text-tinta [&_ul]:space-y-1">
        <header className="space-y-3">
          <Link href="/" aria-label="Início"><Logo /></Link>
          <h1 className="text-3xl font-extrabold">Termos de uso</h1>
          <p className="text-sm text-tinta-suave">Versão de {VERSAO_TERMOS}. Ao criar uma conta, você concorda com estes termos e com a <Link href="/privacidade" className="font-semibold text-realce underline">Política de Privacidade</Link>.</p>
        </header>

        <Secao titulo="1. O que é o Junto">
          <p>O Junto é um aplicativo de conversa no navegador: mensagens 1:1 e chamadas de voz e vídeo (1:1 ou em grupo de até 4 pessoas), com tradução automática por inteligência artificial. O uso é gratuito.</p>
        </Secao>

        <Secao titulo="2. Quem pode usar">
          <ul>
            <li>Só pessoas com <b>18 anos ou mais</b>.</li>
            <li>Cada conta é pessoal. Você é responsável pelo que acontece nela; guarde sua senha com cuidado.</li>
          </ul>
        </Secao>

        <Secao titulo="3. Regras de convivência">
          <p>No Junto, não é permitido:</p>
          <ul>
            <li>enviar spam ou propaganda;</li>
            <li>assediar, ofender ou ameaçar outras pessoas;</li>
            <li>enviar conteúdo impróprio ou ilegal;</li>
            <li>fingir ser outra pessoa.</li>
          </ul>
          <p>Você pode <b>bloquear</b> ou <b>denunciar</b> alguém dentro da conversa. Contas que desrespeitarem estas regras podem ser suspensas ou excluídas.</p>
        </Secao>

        <Secao titulo="4. Tradução por inteligência artificial">
          <ul>
            <li>As traduções de mensagens e de voz são feitas pelo Google Gemini e <b>podem conter erros</b>. Em assuntos importantes (saúde, dinheiro, contratos), confirme o que foi dito com a outra pessoa.</li>
            <li>Nas mensagens, você sempre pode tocar em <b>Ver original</b>.</li>
            <li>Não envie dados sensíveis pelo Junto. Veja os detalhes na <Link href="/privacidade" className="font-semibold text-realce underline">Política de Privacidade</Link>.</li>
          </ul>
        </Secao>

        <Secao titulo="5. Serviço gratuito, sem garantia">
          <p>O Junto é oferecido de graça, do jeito que está. Ele usa serviços gratuitos de terceiros, que têm limites de uso; por isso pode ficar lento, indisponível ou ter funções alteradas sem aviso. Fazemos o possível para mantê-lo funcionando, mas não garantimos que ele estará sempre disponível.</p>
        </Secao>

        <Secao titulo="6. Seu conteúdo">
          <p>O que você escreve, fala e envia continua sendo seu. Você só deve enviar o que tem direito de compartilhar. Você pode editar ou apagar suas mensagens; apagar uma mensagem a remove para todos na conversa.</p>
        </Secao>

        <Secao titulo="7. Encerrar a conta">
          <p>Você pode baixar seus dados ou excluir sua conta quando quiser, em <b>Ajustes</b>. A exclusão apaga na hora seu perfil, as mensagens e fotos que você enviou e o registro das suas chamadas.</p>
        </Secao>

        <Secao titulo="8. Mudanças e contato">
          <p>Se estes termos mudarem de forma importante, a data no topo muda. Dúvidas sobre seus dados: dentro do app, em <b>Ajustes → Seus dados → Falar sobre meus dados</b>.</p>
        </Secao>

        <footer className="flex flex-wrap gap-4 border-t border-marca/10 pt-5 text-sm font-semibold">
          <Link href="/" className="text-realce hover:underline">Início</Link>
          <Link href="/privacidade" className="text-realce hover:underline">Política de Privacidade</Link>
          <Link href="/cadastro" className="text-realce hover:underline">Criar conta</Link>
        </footer>
      </article>
    </main>
  );
}
