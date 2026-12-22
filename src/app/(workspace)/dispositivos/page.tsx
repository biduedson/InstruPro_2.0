import { BookOpen } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getExecutionDrafts } from "../calibracoes/_lib/execution-draft-data";
import { getInstruments } from "../instrumentos/_lib/instrument-data";
import { deviceReviewColumns, deviceReviewSchema } from "./_lib/device-review";
import { DeviceConsole } from "./_components/device-console";

export const metadata: Metadata = { title: "Dispositivos | CalibSys" };

export default async function DevicesPage() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/login");

  const [drafts, instrumentResult, reviewResult] = await Promise.all([
    getExecutionDrafts(),
    getInstruments(),
    supabase
      .from("device_reading_reviews")
      .select(deviceReviewColumns)
      .order("received_at", { ascending: false })
      .limit(30),
  ]);
  const tags = new Map(
    instrumentResult.instruments.map(({ id, tag }) => [id, tag]),
  );
  const choices =
    drafts?.map((draft) => ({
      id: draft.id,
      tag: tags.get(draft.instrument_id) ?? "Instrumento",
      updatedAt: draft.updated_at,
    })) ?? null;
  const reviews = reviewResult.error
    ? null
    : (reviewResult.data ?? []).flatMap((row) => {
        const parsed = deviceReviewSchema.safeParse(row);
        return parsed.success ? [parsed.data] : [];
      });

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Dispositivos</h1>
          <p className="dashboard-subtitle">
            Teste conexões e leituras em um simulador.
          </p>
        </div>
        <div className="dashboard-heading-actions">
          <Button
            variant="outline"
            render={<Link href="/dispositivos/catalogo" />}
          >
            <BookOpen aria-hidden="true" /> Catálogo de equipamentos
          </Button>
        </div>
      </div>
      <DeviceConsole
        key={data.user.id}
        accountId={data.user.id}
        drafts={choices}
        reviews={reviews}
      />
    </div>
  );
}
