import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { getAuthenticatedUser } from "@/lib/supabase/auth";

type Props = {
  children: ReactNode;
};

export default async function WorkspaceLayout({ children }: Props) {
  const user = await getAuthenticatedUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <WorkspaceShell email={user.email ?? "Usuário Google"}>
      {children}
    </WorkspaceShell>
  );
}
