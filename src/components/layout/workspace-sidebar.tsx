import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import {
  isNavigationItemActive,
  preferenceNavigation,
  workspaceNavigation,
} from "@/components/layout/workspace-navigation";

type Props = {
  pathname: string;
  onNavigate: () => void;
};

export function WorkspaceSidebar({ pathname, onNavigate }: Props) {
  return (
    <div className="flex h-full flex-col px-[18px] pt-[30px] pb-5 max-lg:px-[13px]">
      <Link
        href="/"
        onClick={onNavigate}
        className="flex items-center gap-[10px] border-b border-sidebar-border px-[9px] pb-[26px] text-sidebar-foreground no-underline max-lg:gap-[7px] max-lg:px-1"
      >
        <BrandMark />
        <span className="text-[16px] leading-[1.4] font-extrabold max-lg:text-sm">
          INSTRUPRO
          <span className="block text-[10px] font-medium tracking-[2px] text-sidebar-muted">
            <span>GESTÃO</span>
            <span className="ml-1 rounded border border-sidebar-border px-1 py-0.5 text-[9px] tracking-normal">
              2.0
            </span>
          </span>
        </span>
      </Link>

      <nav aria-label="Navegação principal" className="pt-1">
        <p className="px-3 pt-[29px] pb-[13px] text-[10px] font-bold tracking-[1.5px] text-sidebar-muted">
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
              className={`relative mb-[5px] flex h-[45px] items-center gap-3 rounded-md px-3 text-xs font-semibold no-underline transition-colors before:absolute before:inset-y-[10px] before:-left-[18px] before:w-[3px] before:rounded-r before:bg-primary hover:bg-sidebar-accent hover:text-sidebar-foreground max-lg:before:-left-[13px] ${
                active
                  ? "bg-sidebar-accent text-sidebar-foreground before:content-['']"
                  : "text-sidebar-muted before:content-none"
              }`}
            >
              <Icon className="size-[18px] shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <nav aria-label="Preferências">
        <p className="px-3 pt-6 pb-[13px] text-[10px] font-bold tracking-[1.5px] text-sidebar-muted">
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
              className={`relative mb-[5px] flex h-[45px] items-center gap-3 rounded-md px-3 text-xs font-semibold no-underline transition-colors before:absolute before:inset-y-[10px] before:-left-[18px] before:w-[3px] before:rounded-r before:bg-primary hover:bg-sidebar-accent hover:text-sidebar-foreground max-lg:before:-left-[13px] ${
                active
                  ? "bg-sidebar-accent text-sidebar-foreground before:content-['']"
                  : "text-sidebar-muted before:content-none"
              }`}
            >
              <Icon className="size-[18px] shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
              {item.external && (
                <ArrowUpRight className="ml-auto size-[13px]" aria-hidden="true" />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto">
        <div className="border-t border-sidebar-border px-3 py-5 text-[11px] leading-[1.8] text-sidebar-muted">
          <strong className="block text-xs font-semibold text-sidebar-foreground">
            <span className="mr-1.5 inline-block size-1.5 rounded-full bg-success" />
            Ambiente de trabalho
          </strong>
          Instrumentação industrial
        </div>
        <p className="pt-5 text-center text-[9px] tracking-[1px] text-sidebar-muted">
          TECNOLOGIA · PRECISÃO · GESTÃO
        </p>
      </div>
    </div>
  );
}
