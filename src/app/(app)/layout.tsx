import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Shell } from "@/components/Shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("id, username, display_name, primary_language, avatar_color, avatar_path").eq("id", user.id).single();
  if (!me) redirect("/login");
  return <Shell me={me}>{children}</Shell>;
}
