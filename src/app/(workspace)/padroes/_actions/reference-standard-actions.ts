"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getWorkspaceOperator } from "@/lib/workspace-access";
import { referenceImpactInputSchema } from "../_lib/reference-impact";
import { isReferencePdf } from "../_lib/reference-certificate-pdf";
import { certificateInputSchema, standardInputSchema } from "../_lib/reference-standard-schema";

export type ReferenceActionResult = { status: "success" | "error"; message: string } | null;

export async function saveReferenceStandard(
  standardId: string | null,
  _state: ReferenceActionResult,
  form: FormData,
): Promise<ReferenceActionResult> {
  const parsed = standardInputSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  if (standardId && !z.uuid().safeParse(standardId).success) return { status: "error", message: "Padrão inválido." };

  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;
  const query = supabase.from("reference_standards");
  const result = standardId
    ? await query.update(parsed.data).eq("id", standardId).select("id").maybeSingle()
    : await query.insert(parsed.data).select("id").single();

  if (result.error?.code === "23505") return { status: "error", message: "Já existe um padrão com esse código." };
  if (result.error || !result.data) return { status: "error", message: "Não foi possível salvar o padrão." };
  const detail = `/padroes/${result.data.id}`;
  revalidatePath("/padroes");
  revalidatePath(detail);
  if (!standardId) redirect(detail);
  return { status: "success", message: "Padrão atualizado." };
}

export async function addReferenceCertificate(
  standardId: string,
  _state: ReferenceActionResult,
  form: FormData,
): Promise<ReferenceActionResult> {
  const parsed = certificateInputSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  if (!z.uuid().safeParse(standardId).success) return { status: "error", message: "Padrão inválido." };

  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;
  const { error } = await supabase.from("reference_standard_certificates").insert({
    ...parsed.data, standard_id: standardId,
  });
  if (error?.code === "23505") return { status: "error", message: "Essa revisão já está cadastrada." };
  if (error) return { status: "error", message: "Não foi possível registrar o certificado." };
  revalidatePath(`/padroes/${standardId}`);
  return { status: "success", message: "Revisão do certificado registrada." };
}

const invalidationInput = z.object({
  standardId: z.uuid(),
  certificateId: z.uuid(),
  reason: z.string().trim().min(10, "Descreva o motivo em pelo menos 10 caracteres.").max(1000),
});

export async function invalidateReferenceCertificate(
  standardId: string,
  certificateId: string,
  _state: ReferenceActionResult,
  form: FormData,
): Promise<ReferenceActionResult> {
  const parsed = invalidationInput.safeParse({ standardId, certificateId, reason: form.get("reason") });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const { error } = await supabase.rpc("invalidate_reference_certificate", {
    target_certificate: parsed.data.certificateId,
    invalidation_reason: parsed.data.reason,
  });
  if (error?.code === "23505") return { status: "error", message: "Esta revisão já foi invalidada." };
  if (error?.code === "42501") return { status: "error", message: "Somente um administrador pode invalidar uma revisão." };
  if (error) return { status: "error", message: "Não foi possível invalidar a revisão." };

  revalidatePath(`/padroes/${parsed.data.standardId}`);
  revalidatePath("/calibracoes");
  return { status: "success", message: "Revisão invalidada." };
}

const pdfUploadIds = z.object({ standardId: z.uuid(), certificateId: z.uuid() });

export async function uploadReferenceCertificatePdf(
  standardId: string,
  certificateId: string,
  _state: ReferenceActionResult,
  form: FormData,
): Promise<ReferenceActionResult> {
  const ids = pdfUploadIds.safeParse({ standardId, certificateId });
  if (!ids.success) return { status: "error", message: "Revisão inválida." };
  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;
  const file = form.get("pdf");
  if (!(file instanceof File) || !await isReferencePdf(file)) {
    return { status: "error", message: "Selecione um arquivo PDF de até 5 MB." };
  }

  const { data: revision, error: lookupError } = await supabase.from("reference_standard_certificates")
    .select("id").eq("id", ids.data.certificateId).eq("standard_id", ids.data.standardId).maybeSingle();
  if (lookupError || !revision) return { status: "error", message: "Revisão indisponível." };

  const content = "\\x" + Buffer.from(await file.arrayBuffer()).toString("hex");
  const { error } = await supabase.from("reference_certificate_pdfs").insert({ certificate_id: revision.id, content });
  if (error?.code === "23505") return { status: "error", message: "Esta revisão já tem um PDF anexado." };
  if (error) return { status: "error", message: "Não foi possível anexar o PDF." };

  revalidatePath(`/padroes/${ids.data.standardId}`);
  return { status: "success", message: "PDF anexado à revisão." };
}

export async function recordReferenceImpact(
  standardId: string,
  certificateId: string,
  calibrationId: string,
  _state: ReferenceActionResult,
  form: FormData,
): Promise<ReferenceActionResult> {
  const parsed = referenceImpactInputSchema.safeParse({
    ...Object.fromEntries(form), standardId, certificateId, calibrationId,
  });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Dados inválidos." };

  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;
  const { error } = await supabase.rpc("record_reference_impact", {
    target_certificate: parsed.data.certificateId,
    target_calibration: parsed.data.calibrationId,
    review_outcome: parsed.data.outcome,
    review_responsible: parsed.data.responsible,
    review_notes: parsed.data.notes,
    review_evidence_url: parsed.data.evidenceUrl || null,
  });
  if (error?.code === "42501") return { status: "error", message: "Somente um administrador pode concluir a análise de impacto." };
  if (error?.message === "impact_review_closed" || error?.code === "23505") {
    return { status: "error", message: "Esta análise já foi concluída. Atualize a ficha." };
  }
  if (error) return { status: "error", message: "Não foi possível salvar a tratativa." };
  revalidatePath(`/padroes/${parsed.data.standardId}`);
  return { status: "success", message: "Tratativa registrada." };
}
