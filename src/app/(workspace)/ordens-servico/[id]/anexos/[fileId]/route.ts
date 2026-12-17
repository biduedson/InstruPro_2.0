import { z } from "zod";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { workOrderFileType } from "../../../_lib/work-order-schema";

type Context = { params: Promise<{ id: string; fileId: string }> };
const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const attachmentSchema = z.object({ file_name: z.string(), mime_type: workOrderFileType, content: z.string().regex(/^\\x(?:[0-9a-f]{2})+$/i) });

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  const { id, fileId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(fileId).success) {
    return new Response("Anexo indisponível.", { status: 404, headers: privateHeaders });
  }
  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return new Response("Sessão necessária.", { status: 401, headers: privateHeaders });
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return new Response("Complete seu perfil para acessar este arquivo.", { status: 403, headers: privateHeaders });
  }

  const result = await supabase.rpc("download_work_order_file", { target_order: id, target_file: fileId }).maybeSingle();
  if (result.error?.code === "42501") {
    return new Response("Você não tem permissão para baixar este arquivo.", { status: 403, headers: privateHeaders });
  }
  if (result.error) return new Response("Falha ao consultar o anexo.", { status: 500, headers: privateHeaders });
  const file = attachmentSchema.safeParse(result.data);
  if (!file.success) return new Response("Anexo indisponível.", { status: 404, headers: privateHeaders });
  const bytes = new Uint8Array(Buffer.from(file.data.content.slice(2), "hex"));
  const safeName = encodeURIComponent(file.data.file_name).replace(/['()*]/g, (character) =>
    "%" + character.charCodeAt(0).toString(16).toUpperCase());
  return new Response(bytes, { headers: {
    ...privateHeaders,
    "Content-Type": file.data.mime_type,
    "Content-Disposition": "attachment; filename*=UTF-8''" + safeName,
    "Content-Length": String(bytes.byteLength),
  } });
}
