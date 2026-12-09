import Link from "next/link";
import { Button } from "@/components/ui/button";

export function CertificateEmpty() {
  return (
    <div className="dashboard-empty">
      <p>Seus certificados aparecerão aqui.</p>
      <p className="mt-1">Registre uma calibração para gerar o primeiro certificado.</p>
      <Button className="mt-4" render={<Link href="/calibracoes" />}>Nova calibração</Button>
    </div>
  );
}
