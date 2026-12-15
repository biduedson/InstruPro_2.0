import { Alert, AlertDescription } from "@/components/ui/alert";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { z } from "zod";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { InventoryImport } from "./_components/inventory-import";
import { InventoryReceipt } from "./_components/inventory-receipt";
import { inventoryOutcomesSchema } from "./_lib/inventory-receipt";

export const metadata: Metadata = { title: "Importar instrumentos | CalibSys" };

async function getRegisteredTags(): Promise<string[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return null;
  const size = 250;
  const tags: string[] = [];
  for (let start = 0; ; start += size) {
    const { data, error } = await supabase.from("instruments").select("tag")
      .eq("user_id", auth.user.id).is("workspace_unit_id", null).order("tag").range(start, start + size - 1);
    if (error || !data) return null;
    tags.push(...data.map((item) => item.tag));
    if (data.length < size) return tags;
  }
}

type Props = { searchParams: Promise<{ lote?: string | string[] }> };

export default async function ImportInstrumentsPage({ searchParams }: Props) {
  const params = await searchParams;
  if (params.lote !== undefined) {
    const id = z.uuid().safeParse(params.lote);
    const supabase = await createSupabaseServerClient();
    const { data: auth, error: authError } = await supabase.auth.getUser();
    const data = id.success && !authError && auth.user
      ? (await supabase.from("inventory_import_batches").select("results").eq("id", id.data).maybeSingle()).data
      : null;
    const receipt = inventoryOutcomesSchema.safeParse(data?.results);
    return (
      <div className="dashboard-page">
        <div className="dashboard-page-heading">
          <h1>Comprovante de importação</h1>
          <Button variant="outline" render={<Link href="/instrumentos/importar" />}><ArrowLeft aria-hidden="true" /> Voltar à importação</Button>
        </div>
        {id.success && receipt.success
          ? <InventoryReceipt id={id.data} outcomes={receipt.data} historic />
          : <Alert variant="destructive"><AlertDescription>Comprovante indisponível.</AlertDescription></Alert>}
      </div>
    );
  }
  const tags = await getRegisteredTags();
  return (
    <div className="dashboard-page gap-5 [&>.dashboard-page-heading]:mb-0">
      <div className="dashboard-page-heading">
        <div>
          <h1>Prévia de importação de instrumentos</h1>
          <p className="dashboard-subtitle">Confira os instrumentos da planilha antes de cadastrá-los.</p>
        </div>
        <Button variant="outline" render={<Link href="/instrumentos" />}><ArrowLeft aria-hidden="true" /> Voltar a Instrumentos</Button>
      </div>
      {tags
        ? <InventoryImport existingTags={tags} />
        : <Alert variant="destructive"><AlertDescription>Não foi possível consultar as tags cadastradas. Recarregue a página para tentar novamente.</AlertDescription></Alert>}
    </div>
  );
}
