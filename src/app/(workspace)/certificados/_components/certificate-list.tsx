import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CertificateChoice } from "../_lib/certificate-access-data";
import { formatDateLabel } from "@/types/calibration";

type Props = {
  certificates: CertificateChoice[];
  onSelect: (id: string) => void;
};

export function CertificateList({ certificates, onSelect }: Props) {
  return (
    <Card role="region" aria-labelledby="certificate-list-heading">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <h2 id="certificate-list-heading" className="flex items-center gap-2">
            <FileCheck2 size={16} className="text-primary" aria-hidden="true" />
            Certificados disponíveis
          </h2>
          <Badge variant="secondary">{certificates.length} registros</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table aria-labelledby="certificate-list-heading">
          <TableHeader>
            <TableRow>
              <TableHead>Certificado</TableHead>
              <TableHead>TAG</TableHead>
              <TableHead>Variável</TableHead>
              <TableHead>Data</TableHead>
              <TableHead>Executante</TableHead>
              <TableHead>Resultado</TableHead>
              <TableHead>
                <span className="sr-only">Abrir</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {certificates.map((certificate) => {
              const approved = certificate.result === "Aprovado";
              return (
                <TableRow key={certificate.id}>
                  <TableCell>{certificate.certificate_number}</TableCell>
                  <TableCell>{certificate.snapshot.tag}</TableCell>
                  <TableCell>{certificate.snapshot.variable}</TableCell>
                  <TableCell>
                    {formatDateLabel(certificate.execution_date)}
                  </TableCell>
                  <TableCell>{certificate.technician}</TableCell>
                  <TableCell>
                    <Badge
                      variant={approved ? "outline" : "destructive"}
                      className={
                        approved
                          ? "border-success/30 bg-success-soft text-success"
                          : undefined
                      }
                    >
                      {certificate.result}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onSelect(certificate.id)}
                    >
                      <FileCheck2 aria-hidden="true" /> Visualizar
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
      <CardFooter className="text-xs text-muted-foreground">
        Selecione um certificado para abrir o documento.
      </CardFooter>
    </Card>
  );
}
