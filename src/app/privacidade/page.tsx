import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { VERSAO_PRIVACIDADE } from "@/lib/privacidade";
import { openGraph } from "@/lib/site";

const DESCRICAO = "Como o Junto trata os seus dados pessoais, de acordo com a LGPD.";
export const metadata: Metadata = {
  title: "Política de Privacidade",
  description: DESCRICAO,
  robots: { index: true, follow: true },
  alternates: { canonical: "/privacidade" },
  openGraph: openGraph({ title: "Política de Privacidade | Junto", description: DESCRICAO, url: "/privacidade" }),
};

const data = VERSAO_PRIVACIDADE.split("-").reverse().join("/");

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <section className="space-y-2"><h2 className="text-xl font-extrabold">{titulo}</h2>{children}</section>;
}

/** Política de Privacidade (LGPD, Lei 13.709/2018). Mudou algo relevante? Atualize o texto e VERSAO_PRIVACIDADE. */
export default function PrivacidadePage() {
  return (
    <main className="min-h-screen px-5 py-8">
      <article className="mx-auto max-w-2xl space-y-7 rounded-3xl bg-cartao p-6 leading-relaxed ring-1 ring-marca/10 md:p-10 [&_li]:ml-5 [&_li]:list-disc [&_p]:text-tinta [&_ul]:space-y-1">
        <header className="space-y-3">
          <Link href="/" aria-label="Início"><Logo /></Link>
          <h1 className="text-3xl font-extrabold">Política de Privacidade</h1>
          <p className="text-sm text-tinta-suave">Versão de {data}. Escrita para ser lida de verdade: sem juridiquês.</p>
        </header>

        <Secao titulo="Resumo">
          <ul>
            <li>Guardamos só o necessário para o Junto funcionar: sua conta, seu perfil, suas conversas e o registro das chamadas.</li>
            <li>Para traduzir, o texto das mensagens, o áudio das mensagens de voz e o das chamadas passam pelo Google Gemini. No plano gratuito que usamos, <b>o Google pode usar esse conteúdo para melhorar os produtos dele, e pessoas do Google podem lê-lo</b>. Não envie dados sensíveis (saúde, documentos, senhas, dados bancários) pelo Junto.</li>
            <li>Os dados ficam em servidores nos <b>Estados Unidos</b>.</li>
            <li>Não vendemos dados, não mostramos anúncios e não usamos rastreadores.</li>
            <li>Você pode baixar seus dados e excluir sua conta quando quiser, em <b>Ajustes</b>.</li>
          </ul>
        </Secao>

        <Secao titulo="1. Quem cuida dos seus dados">
          <p>O Junto é um projeto independente. O controlador dos dados é o desenvolvedor responsável pelo Junto. Para qualquer assunto sobre seus dados, use o canal <b>Ajustes → Seus dados → Falar sobre meus dados</b>, dentro do app. Como agente de tratamento de pequeno porte, o Junto mantém esse canal de comunicação no lugar de um encarregado (Resolução CD/ANPD nº 2/2022).</p>
        </Secao>

        <Secao titulo="2. Quais dados guardamos">
          <ul>
            <li><b>Conta:</b> e-mail e senha (a senha é guardada embaralhada, ninguém consegue lê-la).</li>
            <li><b>Perfil:</b> nome, nome de usuário, idioma principal, cor e, se você quiser, uma foto.</li>
            <li><b>Conversas:</b> mensagens que você envia (inclusive as editadas), as traduções delas, as fotos e as mensagens de voz que você manda no chat (o áudio e o texto dele, transcrito automaticamente); pedidos de amizade, bloqueios, denúncias e convites. Mensagem apagada perde o texto, a foto e o áudio na hora, para todos.</li>
            <li><b>Grupos:</b> o nome do grupo, quem criou, quem participa e desde quando. Só amigos podem pôr você num grupo (de até 4 pessoas), e você pode sair quando quiser.</li>
            <li><b>Chamadas:</b> quem participou, quando começou e terminou. <b>O áudio e o vídeo não são gravados.</b></li>
            <li><b>Notificações, se você ativar:</b> para cada aparelho, o endereço que o navegador cria para receber os avisos do Junto e duas chaves públicas dele, que servem para cifrar o aviso. Sem ativar, nada disso existe.</li>
            <li><b>Aceite desta política:</b> a versão aceita, a data e a sua declaração de ter 18 anos ou mais.</li>
            <li><b>Dados técnicos:</b> os provedores registram o endereço IP e dados de acesso por pouco tempo, para segurança. Usamos um cookie de sessão para manter você conectado e guardamos no seu navegador a escolha de modo claro ou escuro e se as notificações estão ligadas naquele aparelho. Não há cookies de propaganda nem de análise.</li>
          </ul>
        </Secao>

        <Secao titulo="3. Para que usamos e com qual base legal">
          <ul>
            <li><b>Fazer o Junto funcionar</b> (conta, conversas, chamadas, perfil): execução do contrato com você (art. 7º, V, da LGPD).</li>
            <li><b>Traduzir mensagens e chamadas pelo Google Gemini</b>, inclusive com o uso que o Google faz do conteúdo no plano gratuito: seu consentimento (art. 7º, I), dado no cadastro. A tradução é o centro do Junto; sem ela o serviço não funciona. Você pode revogar o consentimento quando quiser, excluindo a conta.</li>
            <li><b>Avisar de mensagens e ligações com o Junto fechado (notificações)</b>: seu consentimento (art. 7º, I), dado ao tocar em <b>Ativar</b>. Para retirar, toque em <b>Desligar notificações</b> em Ajustes; sair da conta também desliga naquele aparelho.</li>
            <li><b>Segurança e prevenção de abuso</b> (limites de uso, denúncias, bloqueios, registros técnicos): legítimo interesse (art. 7º, IX), sempre no mínimo necessário.</li>
          </ul>
        </Secao>

        <Secao titulo="4. Com quem os dados são compartilhados">
          <ul>
            <li><b>Supabase</b> (EUA): banco de dados, login e armazenamento das fotos (de perfil e do chat) e das mensagens de voz.</li>
            <li><b>Vercel</b> (EUA): hospedagem do site.</li>
            <li><b>Google Gemini</b> (EUA): tradução de texto e de voz. Recebe o texto das mensagens, o áudio das mensagens de voz (para escrever o que foi dito) e o áudio de quem fala na chamada. Veja o aviso sobre o plano gratuito no resumo.</li>
            <li><b>Serviço de notificações do seu navegador</b> (Google, Apple, Mozilla ou Microsoft, conforme o navegador), só se você ativar as notificações: entrega o aviso de mensagem ou de ligação, com o nome de quem enviou e o começo da mensagem. O aviso vai cifrado: o serviço entrega, mas não consegue ler.</li>
            <li><b>Cloudflare</b>: retransmite as chamadas quando a conexão direta não é possível. O áudio e o vídeo passam criptografados e a Cloudflare não tem acesso ao conteúdo.</li>
            <li><b>Outras pessoas no Junto</b>: quem estiver logado pode encontrar você pelo nome ou usuário e ver seu nome, usuário, idioma, cor e foto. A foto fica num endereço público, difícil de adivinhar. Suas mensagens, as fotos e as mensagens de voz só são vistas e ouvidas por quem participa da conversa (ficam em área fechada, abertas só por links temporários). Num grupo, todas as pessoas do grupo veem o que é enviado nele; quem entra depois vê só as mensagens a partir da entrada, e quem sai deixa de ver o grupo.</li>
            <li>Autoridades, só quando a lei obrigar.</li>
          </ul>
        </Secao>

        <Secao titulo="5. Transferência para outros países">
          <p>Todos os provedores acima guardam ou processam dados fora do Brasil, principalmente nos Estados Unidos. Essa transferência acontece com o seu consentimento específico, dado no cadastro (art. 33, VIII, da LGPD), e com as proteções de segurança de cada provedor.</p>
        </Secao>

        <Secao titulo="6. Por quanto tempo guardamos">
          <ul>
            <li>Enquanto sua conta existir.</li>
            <li>Ao excluir a conta, apagamos na hora o perfil, a foto, as fotos e as mensagens de voz enviadas no chat, as mensagens que você enviou e as traduções delas, amizades, bloqueios, denúncias feitas, convites, registros de chamadas, pedidos de privacidade e os aparelhos cadastrados para notificações, e você sai de todos os grupos.</li>
            <li>Quando a última pessoa sai de um grupo, o grupo é apagado com todas as mensagens, fotos e mensagens de voz dele.</li>
            <li>Contagens de limite de uso são apagadas em até 2 dias. Registros técnicos e cópias de segurança dos provedores seguem os prazos deles.</li>
            <li>O que já foi enviado ao Google Gemini segue as regras do Google para o plano gratuito.</li>
          </ul>
        </Secao>

        <Secao titulo="7. Seus direitos (art. 18 da LGPD)">
          <ul>
            <li><b>Ver e levar seus dados:</b> Ajustes → Seus dados → <b>Baixar meus dados</b> (arquivo JSON).</li>
            <li><b>Corrigir:</b> na tela <b>Perfil</b>.</li>
            <li><b>Apagar tudo e revogar o consentimento:</b> Ajustes → Seus dados → <b>Excluir minha conta</b>.</li>
            <li><b>Saber com quem compartilhamos, tirar dúvidas, reclamar ou pedir outra coisa:</b> Ajustes → Seus dados → <b>Falar sobre meus dados</b>. Respondemos em até 15 dias.</li>
            <li>Você também pode reclamar na Autoridade Nacional de Proteção de Dados (ANPD), em <a className="font-semibold text-realce underline" href="https://www.gov.br/anpd" target="_blank" rel="noreferrer">gov.br/anpd</a>.</li>
          </ul>
        </Secao>

        <Secao titulo="8. Segurança">
          <p>Conexão sempre criptografada (HTTPS), regras no banco que deixam cada pessoa ver só o que é dela, senhas embaralhadas, chaves de acesso só no servidor e chamadas criptografadas de ponta a ponta entre os aparelhos. As mensagens de texto não têm criptografia de ponta a ponta: elas ficam guardadas no Junto e passam pelo tradutor. Se acontecer um incidente de segurança que possa causar risco ou dano relevante, avisamos você e a ANPD.</p>
        </Secao>

        <Secao titulo="9. Idade mínima">
          <p>O Junto é só para maiores de 18 anos. Se soubermos de uma conta de menor de idade, ela será excluída.</p>
        </Secao>

        <Secao titulo="10. Mudanças nesta política">
          <p>Se algo importante mudar, a data da versão muda e pedimos o seu aceite de novo antes de você continuar usando o Junto.</p>
        </Secao>

        <footer className="border-t border-marca/10 pt-5 text-sm"><Link href="/" className="font-bold text-realce">← Voltar ao Junto</Link></footer>
      </article>
    </main>
  );
}
