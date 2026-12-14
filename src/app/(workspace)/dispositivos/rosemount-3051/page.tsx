import { Card, CardTitle } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Rosemount3051Diagnostics } from "./_components/rosemount-3051-diagnostics";

export const metadata: Metadata = { title: "Bancada Rosemount 3051 | CalibSys" };

export default function Rosemount3051Page() {
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Bancada Emerson Rosemount 3051</h1>
          <p className="dashboard-subtitle">Simulação de pressão da variante 4–20 mA com HART.</p>
        </div>
        <Button variant="outline" render={<Link href="/dispositivos/catalogo" />}>
          <ArrowLeft aria-hidden="true" /> Voltar ao catálogo
        </Button>
      </div>
      <Rosemount3051Diagnostics />
      <Card className="gap-2 px-4">
        <CardTitle><h2>Escopo da simulação</h2></CardTitle>
        <p>A bancada interpreta a resposta do comando 1, que lê a variável primária de pressão. As leituras simuladas ficam nesta tela. A identificação pelo comando 0, os quadros HART completos e a comunicação com o modem dependem da integração física.</p>
      </Card>
    </div>
  );
}
