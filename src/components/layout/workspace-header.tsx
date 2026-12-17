"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "@/app/_actions/sign-out";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { canViewWorkspaceModule, workspaceHref, workspaceLanding, workspaceModuleFor, type WorkspaceAccess, type WorkspaceRole } from "@/lib/workspace-modules";
import { Input } from "@/components/ui/input";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { getCurrentPageLabel } from "@/components/layout/workspace-navigation";

type Props = {
  email: string;
  roleLabel: string;
  access: WorkspaceAccess;
  scope: string | null;
  role: WorkspaceRole | null;
  onOpenMenu: () => void;
};

const unitRoleLabels: Record<WorkspaceRole, string> = {
  owner: "Responsável pela empresa",
  admin: "Administrador da unidade",
  technician: "Técnico",
  reviewer: "Revisor",
  approver: "Aprovador",
  auditor: "Auditor",
  viewer: "Leitura",
};

const themeChangeEvent = "instrupro-theme-change";

function subscribeToThemeChanges(onChange: () => void): () => void {
  window.addEventListener(themeChangeEvent, onChange);
  return () => window.removeEventListener(themeChangeEvent, onChange);
}

function getThemeSnapshot(): boolean {
  return window.localStorage.getItem("theme") === "dark";
}

function getServerThemeSnapshot(): boolean {
  return false;
}

export function WorkspaceHeader({ email, roleLabel, access, scope, role, onOpenMenu }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const isDark = useSyncExternalStore(
    subscribeToThemeChanges,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );
  const accountName = email.split("@")[0] || "Minha conta";
  const initials =
    accountName
      .split(/[.\s_-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.slice(0, 1).toUpperCase())
      .join("") || "IP";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  function toggleTheme() {
    const nextIsDark = !isDark;
    window.localStorage.setItem("theme", nextIsDark ? "dark" : "light");
    window.dispatchEvent(new Event(themeChangeEvent));
  }

  function searchInstruments(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = search.trim();

    if (query) {
      router.push(workspaceHref(`/instrumentos?q=${encodeURIComponent(query)}`, scope));
    }
  }

  function changeScope(value: string) {
    const selectedRole = value === "personal" ? access.personalRole : access.units.find((unit) => unit.id === value)?.role ?? null;
    const routeModule = workspaceModuleFor(pathname);
    if (routeModule && canViewWorkspaceModule(routeModule, selectedRole, value === "personal")) {
      router.push(workspaceHref(routeModule, value));
    } else {
      router.push(workspaceLanding(selectedRole, value));
    }
  }

  const canSearch = canViewWorkspaceModule("/instrumentos", role, scope === "personal");
  const canOpenAlerts = canViewWorkspaceModule("/alertas", role, scope === "personal");
  return (
    <header className="flex h-[77px] items-center justify-between gap-4 border-b border-border bg-card px-9 max-lg:px-6 max-md:h-[65px] max-md:gap-2 max-md:px-3">
      <div className="flex min-w-0 items-center gap-2.5 text-[13px] text-muted-foreground max-md:gap-1.5 max-md:text-xs">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="hidden border border-border bg-muted/55 text-foreground max-md:inline-flex"
          aria-label="Abrir menu de navegação"
          onClick={onOpenMenu}
        >
          <Menu aria-hidden="true" />
        </Button>
        <Breadcrumb aria-label="Localização no workspace" className="min-w-0">
          <BreadcrumbList className="flex-nowrap gap-2.5 text-[13px] max-md:text-xs">
            <BreadcrumbItem className="max-md:hidden">Workspace</BreadcrumbItem>
            <BreadcrumbSeparator className="max-md:hidden" />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="truncate font-bold">{getCurrentPageLabel(pathname)}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex shrink-0 items-center gap-2.5 max-md:gap-1">
        {access.units.length > 0 && (
          <NativeSelect aria-label="Unidade ativa" className="w-32 max-sm:w-24 lg:w-44"
            value={scope ?? ""} onChange={(event) => changeScope(event.target.value)}>
            {scope === null && <NativeSelectOption value="" disabled>Escolha a unidade</NativeSelectOption>}
            {access.units.map((unit) => <NativeSelectOption key={unit.id} value={unit.id}>{unit.name}</NativeSelectOption>)}
            {access.personalRole && <NativeSelectOption value="personal">Inventário pessoal</NativeSelectOption>}
          </NativeSelect>
        )}
        {canSearch && <form
          className="relative mr-1 hidden w-[clamp(12rem,22vw,18rem)] items-center lg:flex"
          onSubmit={searchInstruments}
        >
          <Search
            className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label="Buscar instrumento"
            placeholder="Buscar instrumento ou TAG..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-11 w-full rounded-[10px] border border-border bg-muted pr-3 pl-9 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/45"
          />
        </form>}

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Mudar para tema ${isDark ? "claro" : "escuro"}`}
          title={`Mudar para tema ${isDark ? "claro" : "escuro"}`}
          aria-pressed={isDark}
          onClick={toggleTheme}
        >
          {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
        </Button>
        {canOpenAlerts && <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Ver alertas de calibração"
          title="Alertas de calibração"
          onClick={() => router.push(workspaceHref("/alertas", scope))}
        >
          <Bell aria-hidden="true" />
        </Button>}
        <div className="mx-1 h-7 w-px bg-border max-md:hidden" />
        <Button
          type="button"
          variant="ghost"
          className="h-11 gap-2.5 border border-border bg-muted/45 px-2.5 max-md:size-10 max-md:border-transparent max-md:bg-transparent max-md:p-0"
          aria-label={`Conta de ${accountName}`}
          onClick={() => router.push(workspaceHref("/perfil", scope))}
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-xs font-extrabold text-accent-foreground">
            {initials}
          </span>
          <span className="text-left max-md:hidden">
            <span className="block max-w-28 truncate text-xs font-bold text-foreground xl:max-w-36">
              {accountName}
            </span>
            <span className="block text-[11px] font-medium text-muted-foreground">
              {scope === "personal" || !role ? roleLabel : unitRoleLabels[role]}
            </span>
          </span>
          <ChevronDown className="size-[13px] max-md:hidden" aria-hidden="true" />
        </Button>
        <form action={signOut}>
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            aria-label="Sair da conta"
            title="Sair da conta"
          >
            <LogOut aria-hidden="true" />
          </Button>
        </form>
      </div>
    </header>
  );
}
