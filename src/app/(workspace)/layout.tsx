import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { getUserProfile, isWorkspaceReadOnly, ROLE_LABELS } from "@/lib/profile";

import { hasManagedUnit } from "./usuarios/_lib/unit-access-data";

type Props = {
  children: ReactNode;
};

export default async function WorkspaceLayout({ children }: Props) {
  const profile = await getUserProfile();

  if (!profile) {
    redirect("/login");
  }

  return (
    <WorkspaceShell
      email={profile.email || "Usuário"}
      roleLabel={ROLE_LABELS[profile.role]}
      readOnly={isWorkspaceReadOnly(profile.role)}
      canManageAccess={await hasManagedUnit(profile.id)}
    >
      {children}
    </WorkspaceShell>
  );
}
