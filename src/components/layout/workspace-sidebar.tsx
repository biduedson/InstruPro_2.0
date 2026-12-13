import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import {
  isNavigationItemActive,
  preferenceNavigation,
  workspaceNavigation,
} from "@/components/layout/workspace-navigation";

const sectionLabelClass = "px-3 pt-4 pb-2 text-[10px] font-bold tracking-[0.13em] text-sidebar-muted";
const navigationLinkClass =
  "group/nav relative flex min-h-10 items-center gap-2.5 rounded-lg border border-transparent px-3 py-2 text-[13px] leading-snug font-semibold text-sidebar-muted no-underline transition-colors hover:bg-sidebar-accent/75 hover:text-sidebar-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300 aria-[current=page]:border-sidebar-border aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground motion-reduce:transition-none before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-sky-300 before:opacity-0 aria-[current=page]:before:opacity-100";
const navigationIconClass = "size-4 shrink-0 group-aria-[current=page]/nav:text-sky-300";

type Props = {
  pathname: string;
  onNavigate: () => void;
};

export function WorkspaceSidebar({ pathname, onNavigate }: Props) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 py-4 [scrollbar-color:var(--sidebar-border)_transparent] [scrollbar-width:thin] xl:px-4">
      <Link
        href="/"
        onClick={onNavigate}
        data-slot="workspace-brand"
        className="shrink-0 rounded-lg border-b border-sidebar-border px-2 pt-2 pb-4 no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300"
      >
        <span className="block rounded-xl bg-white px-3 py-2 ring-1 ring-white/15 shadow-sm">
          <BrandMark />
        </span>
      </Link>

      <nav aria-label="Navegação principal" className="space-y-1 pt-1">
        <p className={sectionLabelClass}>
          GESTÃO DE CALIBRAÇÃO
        </p>
        {workspaceNavigation.map((item) => {
          const Icon = item.icon;
          const active = isNavigationItemActive(pathname, item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={navigationLinkClass}
            >
              <Icon className={navigationIconClass} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <nav aria-label="Preferências" className="mt-3 space-y-1 border-t border-sidebar-border">
        <p className={sectionLabelClass}>
          PREFERÊNCIAS
        </p>
        {preferenceNavigation.map((item) => {
          const Icon = item.icon;
          const active = isNavigationItemActive(pathname, item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={navigationLinkClass}
            >
              <Icon className={navigationIconClass} aria-hidden="true" />
              <span>{item.label}</span>
              {item.external && (
                <ArrowUpRight className="ml-auto size-[13px]" aria-hidden="true" />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto shrink-0 pt-4">
        <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/35 px-3 py-2.5 text-xs leading-relaxed text-sidebar-muted">
          <strong className="block text-xs font-semibold text-sidebar-foreground">
            <span className="mr-1.5 inline-block size-1.5 rounded-full bg-success" />
            Ambiente de trabalho
          </strong>
          Instrumentação industrial
        </div>
        <p className="pt-3 text-center text-[10px] tracking-[0.08em] text-sidebar-muted">
          TECNOLOGIA · PRECISÃO · GESTÃO
        </p>
      </div>
    </div>
  );
}
