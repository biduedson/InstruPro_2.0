import { z } from "zod";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ certificateId: string }> };

const privateHeaders = { "Cache-Control": "private, no-store" };
const attachmentSchema = z.object({ content: z.string().startsWith("\\x") });

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  const { certificateId } = await params;
  if (!z.uuid().safeParse(certificateId).success) {
    return new Response("Anexo não encontrado.", { status: 404, headers: privateHeaders });
  }

  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) {
    return new Response("Sessão necessária.", { status: 401, headers: privateHeaders });
  }
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return new Response("Complete seu perfil para acessar este arquivo.", { status: 403, headers: privateHeaders });
  }

  const { data, error } = await supabase.rpc("download_audited_reference_pdf", { target_certificate: certificateId })
    .select("content").maybeSingle();
  if (error?.code === "42501") {
    return new Response("Você não tem permissão para baixar este arquivo.", { status: 403, headers: privateHeaders });
  }
  if (error) return new Response("Não foi possível baixar o anexo.", { status: 500, headers: privateHeaders });
  if (!data) return new Response("Anexo não encontrado.", { status: 404, headers: privateHeaders });

  const parsed = attachmentSchema.safeParse(data);
  if (!parsed.success) return new Response("Anexo indisponível.", { status: 500, headers: privateHeaders });
  const bytes = new Uint8Array(Buffer.from(parsed.data.content.slice(2), "hex"));

  return new Response(bytes, {
    headers: {
      ...privateHeaders,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="certificado-${certificateId}.pdf"`,
      "Content-Length": String(bytes.byteLength),
      "X-Content-Type-Options": "nosniff",
    },
  });
}
