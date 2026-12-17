import type { UNIT_ROLES } from "@/lib/workspace-unit-roles";

type UnitRole = (typeof UNIT_ROLES)[number];
export type WorkspaceRole = UnitRole | "owner";
export type WorkspaceUnitAccess = { id: string; name: string; role: WorkspaceRole };
export type WorkspaceAccess = { units: WorkspaceUnitAccess[]; personalRole: WorkspaceRole | null };

const managers = ["owner", "admin"] as const;
const operators = [...managers, "technician"] as const;
const reviewers = [...operators, "reviewer", "approver"] as const;
const everyone = [...reviewers, "auditor", "viewer"] as const;

export const workspaceModules = {
  "/": operators,
  "/instrumentos": everyone,
  "/padroes": [...reviewers, "auditor"],
  "/procedimentos": [...reviewers, "auditor"],
  "/calibracoes": reviewers,
  "/dispositivos": operators,
  "/planejamento": operators,
  "/alertas": operators,
  "/ordens-servico": [...operators, "auditor"],
  "/certificados": everyone,
  "/nao-conformidades": [...operators, "auditor"],
  "/relatorios": [...managers, "auditor"],
  "/auditoria": [...managers, "auditor"],
  "/usuarios": managers,
  "/integracoes": managers,
  "/unidades": everyone,
  "/perfil": everyone,
  "/manual": everyone,
} satisfies Record<string, readonly WorkspaceRole[]>;

export type WorkspaceModule = keyof typeof workspaceModules;

export function workspaceModuleFor(pathname: string): WorkspaceModule | null {
  return (Object.keys(workspaceModules) as WorkspaceModule[]).find((module) =>
    module === "/" ? pathname === "/" : pathname === module || pathname.startsWith(module + "/"),
  ) ?? null;
}

export function canViewWorkspaceModule(module: WorkspaceModule, role: WorkspaceRole | null, personal = false): boolean {
  if (module === "/unidades" || module === "/perfil" || module === "/manual") return true;
  if (personal && ["/usuarios", "/integracoes", "/alertas", "/ordens-servico", "/nao-conformidades"].includes(module)) return false;
  const allowed: readonly WorkspaceRole[] = workspaceModules[module];
  return role !== null && allowed.includes(role);
}

export function canOperateWorkspace(role: WorkspaceRole | null): boolean {
  const allowed: readonly WorkspaceRole[] = operators;
  return role !== null && allowed.includes(role);
}

export function workspaceHref(href: string, scope: string | null): string {
  const [path, query] = href.split("?", 2);
  const params = new URLSearchParams(query);
  params.delete("unidade");
  params.delete("escopo");
  if (scope === "personal") params.set("escopo", "pessoal");
  else if (scope) params.set("unidade", scope);
  return params.size ? path + "?" + params : path;
}

export function workspaceLanding(role: WorkspaceRole | null, scope: string | null): string {
  const personal = scope === "personal";
  const allowed = (["/", "/instrumentos", "/unidades"] as const)
    .find((module) => canViewWorkspaceModule(module, role, personal)) ?? "/unidades";
  return workspaceHref(allowed, scope);
}
