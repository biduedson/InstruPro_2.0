import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ChevronDown, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatReviewReason, type DeviceReview } from "../_lib/device-review";
import { formatDeviceTime } from "../_lib/device-workspace";

const labels: Record<DeviceReview["status"], string> = {
  pending: "Aguardando revisão",
  blocked: "Bloqueada",
  confirmed: "Confirmada",
  rejected: "Rejeitada",
};

type Props = {
  reviews: DeviceReview[] | null;
  busy: boolean;
  onOpen: (review: DeviceReview) => void;
};

export function DeviceReviewHistory({ reviews, busy, onOpen }: Props) {
  if (reviews === null)
    return (
      <Alert variant="destructive">
        <AlertDescription>
          Não foi possível carregar as revisões registradas.
        </AlertDescription>
      </Alert>
    );
  if (!reviews.length) return null;
  return (
    <Collapsible className="rounded-md border border-border p-3">
      <CollapsibleTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            className="group h-auto min-h-8 w-full justify-start whitespace-normal text-left"
          />
        }
      >
        <ChevronDown
          aria-hidden="true"
          className="motion-safe:transition-transform group-aria-expanded:rotate-180"
        />
        Revisões registradas
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2">
        <ul className="divide-y divide-border">
          {reviews.map((review) => (
            <li
              key={review.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
            >
              <div className="min-w-0">
                <p className="break-words">
                  <strong>{labels[review.status]}</strong> · {review.device_id}{" "}
                  · {formatDeviceTime(review.received_at)}
                </p>
                {review.replay_count > 0 && (
                  <p className="text-muted-foreground">
                    Reenvios registrados · {review.replay_count}
                  </p>
                )}
                {review.reason && (
                  <p className="break-words text-muted-foreground">
                    {formatReviewReason(review)}
                  </p>
                )}
              </div>
              {review.status === "pending" && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => onOpen(review)}
                >
                  <RotateCcw aria-hidden="true" /> Retomar revisão
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}
