import { getSerialReviewDrafts } from "../_lib/serial-review-drafts";
import { Card, CardTitle } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Cpg2500Diagnostics } from "./_components/cpg2500-diagnostics";

export const metadata: Metadata = { title: "Bancada CPG2500 | CalibSys" };

export default async function Cpg2500Page() {
  const drafts = await getSerialReviewDrafts();
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Bancada WIKA CPG2500</h1>
          <p className="dashboard-subtitle">Consulta de pressão para diagnóstico e validação do adaptador.</p>
        </div>
        <Button variant="outline" render={<Link href="/dispositivos/catalogo" />}><ArrowLeft aria-hidden="true" /> Voltar ao catálogo</Button>
      </div>
      <Cpg2500Diagnostics drafts={drafts} />
      <Card className="gap-2 px-4">
        <CardTitle><h2>Configuração da unidade de bancada</h2></CardTitle>
        <p>Selecione o conjunto de comandos Mensor, formato de saída 2 e eco desativado. A porta usa 57.600 baud, 8 bits, sem paridade e 1 bit de parada.</p>
        <p className="text-muted-foreground">A leitura retorna o canal ativo com sua unidade. Confira o canal e a faixa no visor antes do ensaio.</p>
        <Button nativeButton={false} role="link" variant="link" size="sm" className="px-0" render={<a href="https://www.wika.com/media/Operating-instructions/Operating-instructions/Calibration/Digital-pressure-gauges/oi_cpg2500_en_um.pdf#page=53" />}>
          Manual oficial de operação remota
        </Button>
      </Card>
    </div>
  );
}
