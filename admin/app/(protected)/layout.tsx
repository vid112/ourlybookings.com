import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import { adminApi } from "@/lib/api";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const session = await adminApi<{ user: { id: string; email: string; roles: string[] } }>("/auth/admin/me");
  if (!session?.user) redirect("/login");
  return <AdminShell user={session.user}>{children}</AdminShell>;
}
