"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReportPrintButton() {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()} className="no-print">
      <Printer size={16} aria-hidden="true" />
      Imprimir
    </Button>
  );
}
