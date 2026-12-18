import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NovusSerialDiagnostics } from "../_components/novus-serial-diagnostics";
import { FieldLoggerDiagnostics } from "./_components/fieldlogger-diagnostics";

export const metadata: Metadata = { title: "Bancada NOVUS FieldLogger | CalibSys" };

export default function FieldLoggerPage() {
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Bancada NOVUS FieldLogger</h1>
          <p className="dashboard-subtitle">Leitura de canais analógicos por Modbus RTU.</p>
        </div>
        <Button variant="outline" nativeButton={false} render={<Link href="/dispositivos/catalogo?q=FieldLogger" />}>
          <ArrowLeft aria-hidden="true" /> Voltar ao catálogo
        </Button>
      </div>
      <NovusSerialDiagnostics model="FieldLogger" />
      <FieldLoggerDiagnostics />
    </div>
  );
}
