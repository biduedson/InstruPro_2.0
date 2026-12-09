"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "@/app/_actions/sign-out";
import { Button } from "@/components/ui/button";
import { getCurrentPageLabel } from "@/components/layout/workspace-navigation";

type Props = {
  email: string;
  roleLabel: string;
  onOpenMenu: () => void;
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

export function WorkspaceHeader({ email, roleLabel, onOpenMenu }: Props) {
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
      router.push(`/instrumentos?q=${encodeURIComponent(query)}`);
    }
  }

  return (
    <header className="flex h-[77px] items-center justify-between gap-5 border-b border-border bg-card px-9 max-md:h-[65px] max-md:gap-2 max-md:px-4 max-lg:px-6">
      <div className="flex min-w-0 items-center gap-3 text-xs text-muted-foreground max-md:gap-2 max-md:text-[10px]">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="hidden max-md:inline-flex"
          aria-label="Abrir menu de navegação"
          onClick={onOpenMenu}
        >
          <Menu aria-hidden="true" />
        </Button>
        <span className="max-md:hidden">Workspace</span>
        <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
        <strong className="truncate font-semibold text-foreground">
          {getCurrentPageLabel(pathname)}
        </strong>
      </div>

      <div className="flex shrink-0 items-center gap-[17px] max-md:gap-2">
        <form
          className="relative hidden w-[255px] items-center lg:flex"
          onSubmit={searchInstruments}
        >
          <Search
            className="absolute left-[10px] size-[14px] text-muted-foreground"
            aria-hidden="true"
          />
          <input
            aria-label="Buscar instrumento"
            placeholder="Buscar instrumento ou TAG..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-[35px] w-full rounded-md border border-border bg-muted py-0 pr-3 pl-[30px] text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </form>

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
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Ver alertas de calibração"
          title="Alertas de calibração"
          onClick={() => router.push("/planejamento")}
        >
          <Bell aria-hidden="true" />
        </Button>
        <div className="h-[25px] w-px bg-border max-md:hidden" />
        <Button
          type="button"
          variant="ghost"
          className="h-10 gap-[9px] px-2"
          aria-label={`Conta de ${accountName}`}
          onClick={() => router.push("/perfil")}
        >
          <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-accent text-[11px] font-extrabold text-primary">
            {initials}
          </span>
          <span className="text-left max-md:hidden">
            <span className="block max-w-[140px] truncate text-[11px] font-bold text-foreground">
              {accountName}
            </span>
            <span className="block text-[9px] font-normal text-muted-foreground">
              {roleLabel}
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
