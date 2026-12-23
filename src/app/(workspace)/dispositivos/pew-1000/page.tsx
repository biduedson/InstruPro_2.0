import { Card, CardTitle } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Pew1000Diagnostics } from "./_components/pew-1000-diagnostics";

export const metadata: Metadata = { title: "Bancada PEW-1000 | CalibSys" };

export default function Pew1000Page() {
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Bancada WIKA PEW-1000</h1>
          <p className="dashboard-subtitle">Simulação de pressão por Bluetooth Low Energy.</p>
        </div>
        <Button variant="outline" render={<Link href="/dispositivos/catalogo" />}><ArrowLeft aria-hidden="true" /> Voltar ao catálogo</Button>
      </div>
      <Pew1000Diagnostics />
      <Card className="gap-2 px-4">
        <CardTitle><h2>Leituras e ordem dos bytes</h2></CardTitle>
        <p>O simulador oferece big-endian e little-endian. A leitura normal mostra 1,25 bar nas duas opções. A ordem usada pelo equipamento físico precisa ser confirmada para a variante e o firmware.</p>
        <Button nativeButton={false} role="link" variant="link" size="sm" className="px-0" render={<a href="https://www.wika.com/media/Operating-instructions/Operating-instructions/Pressure/Pressure-sensors/sd_pew_ble_en.pdf#page=16" />}>
          Mapa oficial das características GATT
        </Button>
      </Card>
    </div>
  );
}
