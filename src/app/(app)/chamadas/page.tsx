import { notFound } from "next/navigation";
import { idDoUsuario } from "@/lib/supabase/usuario";
import { HistoricoDeChamadas } from "@/components/HistoricoDeChamadas";

export default async function ChamadasPage() {
  const meId = await idDoUsuario();
  if (!meId) notFound();
  return <HistoricoDeChamadas meId={meId} />;
}
