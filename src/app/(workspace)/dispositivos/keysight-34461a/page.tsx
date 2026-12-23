import { Card, CardTitle } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { KeysightDiagnostics } from "./_components/keysight-diagnostics";

export const metadata: Metadata = { title: "Bancada Keysight 34461A | CalibSys" };

export default function Keysight34461aPage() {
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Bancada Keysight 34461A</h1>
          <p className="dashboard-subtitle">Simulação de uma leitura de tensão contínua por SCPI em LAN.</p>
        </div>
        <Button variant="outline" render={<Link href="/dispositivos/catalogo" />}><ArrowLeft aria-hidden="true" /> Voltar ao catálogo</Button>
      </div>
      <KeysightDiagnostics />
      <Card className="gap-2 px-4">
        <CardTitle><h2>Configuração simulada</h2></CardTitle>
        <p>O multímetro está configurado para uma amostra em tensão contínua. A resposta de <code>READ?</code> contém um valor em volts e termina em quebra de linha.</p>
        <Button nativeButton={false} role="link" variant="link" size="sm" className="px-0" render={<a href="https://www.keysight.com/pk/en/assets/9018-03876/service-manuals/9018-03876.pdf#page=202" />}>
          Guia de programação da Keysight
        </Button>
      </Card>
    </div>
  );
}
