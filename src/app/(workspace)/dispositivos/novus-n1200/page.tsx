import { getSerialReviewDrafts } from "../_lib/serial-review-drafts";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NovusSerialDiagnostics } from "../_components/novus-serial-diagnostics";
import { N1200Diagnostics } from "./_components/n1200-diagnostics";

export const metadata: Metadata = { title: "Bancada NOVUS N1200 | CalibSys" };

export default async function N1200Page() {
  const drafts = await getSerialReviewDrafts();
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Bancada NOVUS N1200</h1>
          <p className="dashboard-subtitle">Leitura da variável de processo por Modbus RTU.</p>
        </div>
        <Button variant="outline" nativeButton={false} render={<Link href="/dispositivos/catalogo?q=N1200" />}>
          <ArrowLeft aria-hidden="true" /> Voltar ao catálogo
        </Button>
      </div>
      <NovusSerialDiagnostics drafts={drafts} model="N1200" />
      <N1200Diagnostics />
    </div>
  );
}
