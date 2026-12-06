import "server-only";

import { z } from "zod";

const supabaseInternalUrlSchema = z.url();

export function getSupabaseServerUrl(publicUrl: string): string {
  const internalUrl = process.env.SUPABASE_INTERNAL_URL;

  if (!internalUrl) {
    return publicUrl;
  }

  const result = supabaseInternalUrlSchema.safeParse(internalUrl);

  if (!result.success) {
    throw new Error(
      "Configuração inválida. SUPABASE_INTERNAL_URL precisa ser uma URL válida.",
    );
  }

  return result.data;
}
