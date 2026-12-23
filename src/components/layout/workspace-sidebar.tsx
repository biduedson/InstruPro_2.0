import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
  canViewWorkspaceModule,
  workspaceHref,
  workspaceLanding,
  type WorkspaceRole,
} from "@/lib/workspace-modules";
import { BrandMark } from "@/components/layout/brand-mark";
import {
  isNavigationItemActive,
  preferenceNavigation,
  workspaceNavigation,
} from "@/components/layout/workspace-navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

type Props = {
  pathname: string;
  onNavigate: () => void;
  scope: string | null;
  role: WorkspaceRole | null;
};

const quality = new Set([
  "/padroes",
  "/procedimentos",
  "/certificados",
  "/nao-conformidades",
  "/auditoria",
  "/relatorios",
]);
const groups = [
  {
    name: "Operação",
    items: workspaceNavigation.filter(({ href }) => !quality.has(href)),
  },
  {
    name: "Qualidade",
    items: [...workspaceNavigation, ...preferenceNavigation].filter(
      ({ href }) => quality.has(href),
    ),
  },
  {
    name: "Administração",
    items: preferenceNavigation.filter(({ href }) => !quality.has(href)),
  },
];
export function WorkspaceSidebar({ pathname, onNavigate, scope, role }: Props) {
  return (
    <Sidebar className="min-h-0 flex-1 px-3 py-4 xl:px-4">
      <SidebarContent className="overscroll-contain [scrollbar-color:var(--sidebar-border)_transparent] [scrollbar-width:thin]">
        <SidebarHeader className="shrink-0 p-0">
          <Link
            href={workspaceLanding(role, scope)}
            onClick={onNavigate}
            data-slot="workspace-brand"
            className="rounded-lg border-b border-sidebar-border px-2 pt-2 pb-4 no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300"
          >
            <BrandMark />
          </Link>
        </SidebarHeader>

        {groups
          .map(({ name, items }) => ({
            name,
            items: items.filter((item) =>
              canViewWorkspaceModule(item.href, role, scope === "personal"),
            ),
          }))
          .filter(({ items }) => items.length)
          .map(({ name, items }) => (
            <nav
              key={name}
              aria-label={name}
              className="pt-1 [&+nav]:mt-3 [&+nav]:border-t [&+nav]:border-sidebar-border"
            >
              <SidebarGroup className="p-0">
                <SidebarGroupLabel className="px-3 text-[10px] font-bold tracking-[0.13em] text-sidebar-muted uppercase">
                  {name}
                </SidebarGroupLabel>
                <SidebarMenu className="gap-1">
                  {items.map(
                    ({ href, icon: Icon, label: itemLabel, external }) => {
                      const active = isNavigationItemActive(pathname, href);
                      return (
                        <SidebarMenuItem key={href}>
                          <SidebarMenuButton
                            isActive={active}
                            aria-current={active ? "page" : undefined}
                            onClick={onNavigate}
                            render={<Link href={workspaceHref(href, scope)} />}
                            className="relative h-10 gap-2.5 rounded-lg border border-transparent px-3 text-[13px] font-semibold text-sidebar-muted no-underline transition-colors hover:text-sidebar-foreground focus-visible:ring-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300 data-[active=true]:border-sidebar-border data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground motion-reduce:transition-none"
                          >
                            {active && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-sky-300"
                              />
                            )}
                            <Icon
                              className="aria-hidden:size-4 group-data-[active=true]/menu-button:text-sky-300"
                              aria-hidden="true"
                            />
                            <span>{itemLabel}</span>
                            {external && (
                              <ArrowUpRight
                                className="ml-auto size-[13px]"
                                aria-hidden="true"
                              />
                            )}
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    },
                  )}
                </SidebarMenu>
              </SidebarGroup>
            </nav>
          ))}

        <SidebarFooter className="mt-auto shrink-0 gap-0 px-0 pt-4 pb-0">
          <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/35 px-3 py-2.5 text-xs leading-relaxed text-sidebar-muted">
            <strong className="block text-xs font-semibold text-sidebar-foreground">
              <span className="mr-1.5 inline-block size-1.5 rounded-full bg-success" />
              Ambiente de trabalho
            </strong>
            Instrumentação industrial
          </div>
        </SidebarFooter>
      </SidebarContent>
    </Sidebar>
  );
}
