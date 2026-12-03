import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { caminhoPedido, idDoUsuario } from "@/lib/supabase/usuario";
import { Shell } from "@/components/Shell";
import { precisaAceitar } from "@/lib/privacidade";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const id = await idDoUsuario(); // login já conferido pelo middleware neste pedido
  if (!id) redirect("/login");
  const supabase = await createClient();
  const { data: me } = await supabase.from("profiles").select("id, username, display_name, primary_language, avatar_color, avatar_path, privacidade_versao").eq("id", id).single();
  if (!me) redirect("/login");
  // LGPD: sem o aceite da versão atual da política, nada do app abre (conversas, chamadas, contatos).
  // A tela de aceite devolve a pessoa para onde ela ia: quem abre o link de uma chamada aceita e já entra nela.
  if (precisaAceitar(me.privacidade_versao)) {
    const ia = await caminhoPedido();
    redirect(ia === "/" ? "/privacidade/aceitar" : `/privacidade/aceitar?next=${encodeURIComponent(ia)}`);
  }
  return <Shell me={me}>{children}</Shell>;
}
