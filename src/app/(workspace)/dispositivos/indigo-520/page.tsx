import { Card, CardTitle } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Indigo520Diagnostics } from "./_components/indigo-520-diagnostics";

export const metadata: Metadata = { title: "Bancada Indigo520 | CalibSys" };

export default function Indigo520Page() {
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Bancada Vaisala Indigo520</h1>
          <p className="dashboard-subtitle">Simulação de pressão barométrica com BARO-1 por Modbus TCP.</p>
        </div>
        <Button variant="outline" render={<Link href="/dispositivos/catalogo" />}><ArrowLeft aria-hidden="true" /> Voltar ao catálogo</Button>
      </div>
      <Indigo520Diagnostics />
      <Card className="gap-2 px-4">
        <CardTitle><h2>Configuração simulada</h2></CardTitle>
        <p>A função 03 consulta dois registradores a partir de 0x002A, com Unit ID 240. A bancada usa uma conexão em memória. O acesso à unidade física depende de homologação.</p>
        <Button nativeButton={false} role="link" variant="link" size="sm" className="px-0" render={<a href="https://docs.vaisala.com/r/M212287EN-AJ/en-US/GUID-04EFD27A-4F40-461F-BED8-021C8B7971F6/GUID-ACC3FE13-F195-4948-87E6-7ED4AF0E577A/GUID-1C3CF7FA-0375-40C6-8616-2F2FEB00F196?contentId=94p3snVQYTckcS4hBx_iXw" />}>
          Mapa de registradores da Vaisala
        </Button>
      </Card>
    </div>
  );
}
