import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { canOperateWorkspace, canViewWorkspaceModule, workspaceHref, workspaceLanding, workspaceModuleFor } from "../src/lib/workspace-modules.ts";

test("the same signed-in account can navigate with different roles in each unit", () => {
  assert.equal(canViewWorkspaceModule("/planejamento", "technician"), true);
  assert.equal(canViewWorkspaceModule("/planejamento", "viewer"), false);
  assert.equal(canViewWorkspaceModule("/instrumentos", "viewer"), true);
  assert.equal(canOperateWorkspace("viewer"), false);
  assert.equal(canViewWorkspaceModule("/certificados", "viewer"), true);
});

test("formal roles and administrative modules remain separate", () => {
  assert.equal(canViewWorkspaceModule("/calibracoes", "reviewer"), true);
  assert.equal(canViewWorkspaceModule("/calibracoes", "approver"), true);
  assert.equal(canViewWorkspaceModule("/auditoria", "auditor"), true);
  assert.equal(canViewWorkspaceModule("/usuarios", "auditor"), false);
  assert.equal(canViewWorkspaceModule("/usuarios", "admin"), true);
  assert.equal(canViewWorkspaceModule("/integracoes", "owner", true), false);
});

test("links carry exactly one scope and the landing page is available to the selected role", () => {
  const unit = randomUUID();
  assert.equal(workspaceModuleFor("/dispositivos/catalogo"), "/dispositivos");
  assert.equal(workspaceModuleFor("/instrumentos-outro"), null);
  assert.equal(workspaceHref("/instrumentos?escopo=pessoal&q=TAG", unit), "/instrumentos?q=TAG&unidade=" + unit);
  assert.equal(workspaceHref("/perfil", unit), "/perfil?unidade=" + unit);
  assert.equal(workspaceHref("/manual", unit), "/manual?unidade=" + unit);
  assert.equal(workspaceLanding("viewer", unit), "/instrumentos?unidade=" + unit);
  assert.equal(workspaceLanding(null, null), "/unidades");
});
