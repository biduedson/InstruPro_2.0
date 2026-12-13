import { z } from "zod";

export const integrationResources = ["instrumentos", "calibracoes", "ordens-servico"] as const;
export const integrationResource = z.enum(integrationResources);
export type IntegrationResource = z.infer<typeof integrationResource>;
export const integrationScopes = ["instrumentos:read", "calibracoes:read", "ordens-servico:read"] as const;
export const integrationScope = z.enum(integrationScopes);
export const integrationLabels: Record<IntegrationResource, string> = {
  instrumentos: "Instrumentos", calibracoes: "Calibrações liberadas", "ordens-servico": "Ordens de serviço",
};

export function getIntegrationBearer(header: string | null): string | null {
  return header?.match(/^Bearer (cal_v1_[A-Za-z0-9_-]{43})$/i)?.[1] ?? null;
}

const querySchema = z.strictObject({
  cursor: z.uuid().optional(),
  limit: z.string().regex(/^[1-9][0-9]{0,2}$/).transform(Number).pipe(z.number().int().max(100)).optional(),
});

export function parseIntegrationQuery(params: URLSearchParams): { cursor: string | null; limit: number } | null {
  if (new Set(params.keys()).size !== params.size) return null;
  const parsed = querySchema.safeParse(Object.fromEntries(params));
  return parsed.success ? { cursor: parsed.data.cursor ?? null, limit: parsed.data.limit ?? 25 } : null;
}
