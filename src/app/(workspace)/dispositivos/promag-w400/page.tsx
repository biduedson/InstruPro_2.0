import { Card, CardTitle } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { PromagDiagnostics } from "./_components/promag-diagnostics";

export const metadata: Metadata = { title: "Bancada Promag W 400 | CalibSys" };

export default function PromagW400Page() {
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Bancada Promag W 400</h1>
          <p className="dashboard-subtitle">Simulação de leitura de vazão por Modbus RTU.</p>
        </div>
        <Button variant="outline" render={<Link href="/dispositivos/catalogo" />}><ArrowLeft aria-hidden="true" /> Voltar ao catálogo</Button>
      </div>
      <PromagDiagnostics />
      <Card className="gap-2 px-4">
        <CardTitle><h2>Configuração simulada</h2></CardTitle>
        <p>Endereço 1, função 03, ordem de bytes 1–0–3–2. O simulador consulta a unidade e a vazão volumétrica em registros separados.</p>
        <Button nativeButton={false} role="link" variant="link" size="sm" className="px-0" render={<a href="https://bdih-download.endress.com/file/d23e2286b7982532075e2633d6597bbf/GP01045DEN_0221-00.pdf#page=185" />}>
          Mapa oficial de registros
        </Button>
      </Card>
    </div>
  );
}
