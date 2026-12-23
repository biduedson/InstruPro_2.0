import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { isProfileComplete } from "@/lib/profile-completion-path";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { getUserProfile, ROLE_LABELS } from "@/lib/profile";

import { getWorkspaceNavigationAccess } from "@/lib/workspace-navigation-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Props = {
  children: ReactNode;
};

export default async function WorkspaceLayout({ children }: Props) {
  const profile = await getUserProfile();

  if (!profile) {
    redirect("/login");
  }

  if (!isProfileComplete(profile)) {
    redirect("/completar-perfil");
  }

  const supabase = await createSupabaseServerClient();
  const access = await getWorkspaceNavigationAccess(
    supabase,
    profile.id,
    profile.role,
  );
  return (
    <WorkspaceShell
      email={profile.email || "Usuário"}
      roleLabel={ROLE_LABELS[profile.role]}
      access={access}
    >
      {children}
    </WorkspaceShell>
  );
}
