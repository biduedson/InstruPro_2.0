import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import {
  getCompleteCertificateReturnPath,
  completeCertificatePath,
} from "@/lib/certificate-verification-path";
import { hasCompletedProfile } from "@/lib/profile";
import { getProfileCompletionPath } from "@/lib/profile-completion-path";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { workspaceHref } from "@/lib/workspace-modules";

const linkSchema = z.object({
  calibration_id: z.uuid(),
  revision: z.number().int().positive(),
});
const scopeSchema = z.object({ workspace_unit_id: z.uuid().nullable() });

type Props = { params: Promise<{ codigo: string }> };

export default async function CompleteCertificatePage({
  params,
}: Props): Promise<never> {
  const { codigo } = await params;
  const returnPath = getCompleteCertificateReturnPath(
    completeCertificatePath(codigo),
  );
  if (!returnPath) notFound();

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?" + new URLSearchParams({ retorno: returnPath }));
  if (!(await hasCompletedProfile(supabase, user.id)))
    redirect(getProfileCompletionPath(returnPath));

  const link = await supabase
    .from("calibration_certificate_verification_links")
    .select("calibration_id, revision")
    .eq("token", codigo)
    .is("revoked_at", null)
    .maybeSingle();
  const edition = linkSchema.safeParse(link.data);
  if (link.error || !edition.success) notFound();

  const calibration = await supabase
    .from("calibrations")
    .select("workspace_unit_id")
    .eq("id", edition.data.calibration_id)
    .eq("review_state", "released")
    .maybeSingle();
  const scope = scopeSchema.safeParse(calibration.data);
  if (calibration.error || !scope.success) notFound();

  const search = new URLSearchParams({
    id: edition.data.calibration_id,
    revisao: String(edition.data.revision),
  });
  redirect(
    workspaceHref(
      "/certificados?" + search,
      scope.data.workspace_unit_id ?? "personal",
    ),
  );
}
