import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Donos do Reino: ids de usuário (não e-mails) separados por vírgula em REINO_DONOS, variável só do servidor.
 * Id e não e-mail porque o cadastro não exige confirmar o e-mail: alguém poderia criar uma conta com o e-mail do dono.
 */
export function idsDosDonos(valor: string = process.env.REINO_DONOS ?? ""): string[] {
  return valor.split(",").map((s) => s.trim().toLowerCase()).filter((s) => UUID.test(s));
}

export function ehDono(userId: string | null | undefined, valor?: string): boolean {
  return !!userId && idsDosDonos(valor).includes(userId.toLowerCase());
}

/** Para páginas, rotas e ações do Reino: quem não é dono recebe 404, como se o Reino não existisse. */
export async function exigirDono() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !ehDono(user.id)) notFound();
  return user;
}
