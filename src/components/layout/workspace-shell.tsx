"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { WorkspaceHeader } from "@/components/layout/workspace-header";
import { WorkspaceSidebar } from "@/components/layout/workspace-sidebar";

type Props = {
  children: ReactNode;
  email: string;
  roleLabel: string;
  readOnly: boolean;
  canManageAccess: boolean;
};

export function WorkspaceShell({ children, email, roleLabel, readOnly, canManageAccess }: Props) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMobileMenu = () => setMobileMenuOpen(false);

  return (
    <div data-slot="workspace-shell" className="min-h-svh bg-background md:pl-[210px] xl:pl-[238px]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[210px] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex xl:w-[238px]">
        <WorkspaceSidebar pathname={pathname} onNavigate={closeMobileMenu} canManageAccess={canManageAccess} />
      </aside>

      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent
          side="left"
          className="gap-0 overflow-hidden border-sidebar-border bg-sidebar p-0 text-sidebar-foreground data-[side=left]:w-[min(18rem,85vw)] data-[side=left]:sm:max-w-[18rem] [&_[data-slot=workspace-brand]]:pr-12 [&_[data-slot=sheet-close]]:bg-sidebar-accent [&_[data-slot=sheet-close]]:text-sidebar-foreground"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Menu do workspace</SheetTitle>
            <SheetDescription>Navegue pelas áreas do CalibSys.</SheetDescription>
          </SheetHeader>
          <WorkspaceSidebar pathname={pathname} onNavigate={closeMobileMenu} canManageAccess={canManageAccess} />
        </SheetContent>
      </Sheet>

      <div className="min-h-svh flex flex-col overflow-x-hidden">
        <WorkspaceHeader
          email={email}
          roleLabel={roleLabel}
          onOpenMenu={() => setMobileMenuOpen(true)}
        />
        <div className="flex min-h-[calc(100svh-77px)] flex-col max-md:min-h-[calc(100svh-65px)]">
          <main className="flex-1 px-9 py-8 max-md:px-4 max-md:py-6 min-w-0 w-full overflow-x-hidden">
            {readOnly && <p className="mb-4 rounded-lg border border-border bg-muted px-4 py-3 text-sm">Seu perfil pessoal tem acesso somente para consulta.</p>}
            {children}
          </main>
          <footer className="flex items-center justify-between gap-3 border-t border-border px-9 py-5 text-[11px] text-muted-foreground max-md:flex-col max-md:items-start max-md:px-4">
            <span>© 2026 CALIBSYS · Tecnologia, Precisão e Gestão.</span>
            <span>Workspace autenticado · Versão 2.0</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
