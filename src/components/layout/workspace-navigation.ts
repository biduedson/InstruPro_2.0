import {
  AlertTriangle,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  FileCheck2,
  ClipboardList,
  Gauge,
  LayoutDashboard,
  ListChecks,
  Plug,
  Ruler,
  Settings2,
  SlidersHorizontal,
  Users,
  Webhook,
  type LucideIcon,
} from "lucide-react";

type NavigationItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  external?: boolean;
  requiresAccessAdmin?: boolean;
};

export const workspaceNavigation: NavigationItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/instrumentos", label: "Instrumentos", icon: Gauge },
  { href: "/padroes", label: "Padrões de referência", icon: Ruler },
  { href: "/procedimentos", label: "Procedimentos", icon: ClipboardList },
  { href: "/calibracoes", label: "Calibrações", icon: SlidersHorizontal },
  { href: "/dispositivos", label: "Dispositivos", icon: Plug },
  { href: "/planejamento", label: "Planejamento", icon: CalendarDays },
  { href: "/alertas", label: "Alertas", icon: Bell },
  { href: "/ordens-servico", label: "Ordens de serviço", icon: ListChecks },
  { href: "/certificados", label: "Certificados", icon: FileCheck2 },
  { href: "/nao-conformidades", label: "Não conformidades", icon: AlertTriangle },
  { href: "/relatorios", label: "Relatórios e histórico", icon: ChartNoAxesCombined },
];

export const preferenceNavigation: NavigationItem[] = [
  { href: "/unidades", label: "Empresas e unidades", icon: Building2 },
  { href: "/usuarios", label: "Usuários e acessos", icon: Users, requiresAccessAdmin: true },
  { href: "/integracoes", label: "Integrações", icon: Webhook },
  { href: "/perfil", label: "Meu perfil", icon: Settings2 },
  { href: "/manual", label: "Manual técnico", icon: BookOpen },
];

export function isNavigationItemActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

export function getCurrentPageLabel(pathname: string): string {
  const activeItem = [...workspaceNavigation, ...preferenceNavigation].find((item) =>
    isNavigationItemActive(pathname, item.href),
  );

  return activeItem?.label ?? "Workspace";
}
