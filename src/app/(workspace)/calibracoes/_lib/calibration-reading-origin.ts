import { z } from "zod";

export const automaticReadingOriginSchema = z.object({
  source: z.string().trim().min(1).max(160),
  captured_at: z.iso.datetime({ offset: true }),
  batch_id: z.uuid().optional(),
  source_line: z.number().int().min(2).max(9999999).optional(),
});

export type AutomaticReadingOrigin = z.infer<typeof automaticReadingOriginSchema>;

export function formatReadingOrigin(origin: AutomaticReadingOrigin | undefined): string {
  if (!origin) return "Manual";
  const date = new Date(origin.captured_at);
  const source = origin.source_line ? origin.source + " · linha " + origin.source_line : origin.source;
  return `Importada · ${source} · ${date.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}`;
}
