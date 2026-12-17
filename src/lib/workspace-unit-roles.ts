import { z } from "zod";

// Códigos persistidos pelo banco. Os nomes exibidos podem variar por idioma.
export const PAPEIS_DA_UNIDADE = {
  administrador: "admin",
  tecnico: "technician",
  revisor: "reviewer",
  aprovador: "approver",
  auditor: "auditor",
  leitura: "viewer",
} as const;

export const UNIT_ROLES = Object.values(PAPEIS_DA_UNIDADE);
export const unitRole = z.enum(UNIT_ROLES);
