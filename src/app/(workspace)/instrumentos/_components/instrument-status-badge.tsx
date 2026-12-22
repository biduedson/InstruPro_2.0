import { Badge } from "@/components/ui/badge";
import type { CalibrationStatus } from "@/types/calibration";

const statusClasses: Record<CalibrationStatus, string> = {
  "Em dia": "bg-success-soft text-success",
  "Próximo do vencimento": "bg-warning-soft text-warning",
  Vencido: "bg-danger-soft text-danger",
  "Sem calibração": "bg-muted text-muted-foreground",
  Reprovado: "bg-danger-soft text-danger",
};

export function InstrumentStatusBadge({ status }: { status: CalibrationStatus }) {
  return (
    <Badge
      variant="secondary"
      className={`${statusClasses[status]} h-auto max-w-full gap-1.5 py-0.5 whitespace-normal`}
    >
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
      {status}
    </Badge>
  );
}
