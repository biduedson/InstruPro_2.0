import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { referenceChoiceSchema, type ReferenceChoice } from "./reference-choice";

export async function getReferenceChoices(id?: string): Promise<ReferenceChoice[] | null> {
  const supabase = await createSupabaseServerClient();
  const choices = supabase.from("reference_standard_certificates")
    .select("id, issuer, certificate_number, revision, issued_on, valid_until, quantity, unit, range_min, range_max, standard:reference_standards!reference_certificates_standard_owner_fkey!inner(code, status, quantity, unit, range_min, range_max), invalidation:reference_certificate_invalidations!reference_invalidations_certificate_fkey(certificate_id)")
    .eq("standard.status", "Ativo")
    .is("invalidation", null)
    .order("issued_on", { ascending: false })
    .order("revision", { ascending: false })
    .order("id");
  const { data, error } = await (id ? choices.eq("id", id) : choices);
  if (error) return null;
  const parsed = z.array(referenceChoiceSchema).safeParse(data);
  return parsed.success ? parsed.data : null;
}
