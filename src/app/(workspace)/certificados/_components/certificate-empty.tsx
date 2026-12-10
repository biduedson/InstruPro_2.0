import Link from "next/link";
import { FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CertificateEmpty() {
  return (
    <div className="certificate-empty-state">
      <FileCheck2 className="certificate-empty-icon" size={35} strokeWidth={1.8} aria-hidden="true" />
      <h2>Seus certificados aparecerão aqui</h2>
      <p>Registre uma calibração para gerar o primeiro certificado.</p>
      <Button className="mt-2" render={<Link href="/calibracoes" />}>Nova calibração</Button>
    </div>
  );
}
