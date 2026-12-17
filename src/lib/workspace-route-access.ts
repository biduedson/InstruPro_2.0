import "server-only";

import { z } from "zod";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceNavigationAccess } from "@/lib/workspace-navigation-access";
import { canOperateWorkspace, canViewWorkspaceModule, workspaceHref, workspaceLanding, workspaceModuleFor } from "@/lib/workspace-modules";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type RouteAccess = { status: "allowed" } | { status: "denied" } | { status: "redirect"; destination: string };

export async function resolveWorkspaceRoute(
  supabase: Client,
  accountId: string,
  profileRole: string,
  url: URL,
): Promise<RouteAccess> {
  const routeModule = workspaceModuleFor(url.pathname);
  if (!routeModule || routeModule === "/perfil" || routeModule === "/manual" || routeModule === "/unidades") return { status: "allowed" };

  const selectedUnit = url.searchParams.get("unidade");
  const selectedPersonal = url.searchParams.get("escopo") === "pessoal";
  if (url.searchParams.getAll("unidade").length > 1 ||
      (selectedUnit !== null && (selectedPersonal || !z.uuid().safeParse(selectedUnit).success))) {
    return { status: "denied" };
  }

  const access = await getWorkspaceNavigationAccess(supabase, accountId, profileRole, selectedUnit === null);
  const resource = /^\/(instrumentos|ordens-servico)\/([^/]+)(?:\/editar)?\/?$/.exec(url.pathname);
  let requestedUnit = selectedUnit;
  let personal = selectedPersonal;
  if (resource && resource[2] !== "importar") {
    if (!z.uuid().safeParse(resource[2]).success) return { status: "denied" };
    const table = resource[1] === "instrumentos" ? "instruments" : "work_orders";
    const { data, error } = await supabase.from(table).select("workspace_unit_id").eq("id", resource[2]).maybeSingle();
    if (error) throw new Error("Não foi possível conferir o escopo do registro.");
    if (!data || (selectedUnit !== null && selectedUnit !== data.workspace_unit_id) ||
        (selectedPersonal && data.workspace_unit_id !== null)) return { status: "denied" };
    requestedUnit = data.workspace_unit_id;
    personal = requestedUnit === null;
  } else if (/^\/instrumentos\/importar\/?$/.test(url.pathname)) {
    if (selectedUnit !== null) return { status: "denied" };
    personal = true;
  }

  const unit = personal ? null : requestedUnit !== null
    ? access.units.find((option) => option.id === requestedUnit)
    : access.units[0];
  const scope = unit?.id ?? (access.personalRole && (personal || !access.units.length) ? "personal" : null);
  const role = unit?.role ?? (scope === "personal" ? access.personalRole : null);
  if ((requestedUnit !== null && !unit) || (personal && scope !== "personal")) return { status: "denied" };

  if (routeModule === "/instrumentos" &&
      (/\/editar\/?$/.test(url.pathname) || /^\/instrumentos\/importar\/?$/.test(url.pathname)) &&
      !canOperateWorkspace(role)) return { status: "denied" };

  if (!canViewWorkspaceModule(routeModule, role, scope === "personal")) {
    if (routeModule === "/" && selectedUnit === null && !selectedPersonal) {
      return { status: "redirect", destination: workspaceLanding(role, scope) };
    }
    return { status: "denied" };
  }

  const destination = workspaceHref(url.pathname + url.search, scope === "personal" && !access.units.length ? null : scope);
  return destination === url.pathname + url.search ? { status: "allowed" } : { status: "redirect", destination };
}
