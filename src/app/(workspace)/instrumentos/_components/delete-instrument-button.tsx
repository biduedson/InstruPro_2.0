"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteInstrument } from "@/app/_actions/instrument-actions";
import { Button } from "@/components/ui/button";

export function DeleteInstrumentButton({
  id,
  tag,
}: {
  id: string;
  tag: string;
}) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleDelete() {
    if (
      !window.confirm(
        `Excluir o instrumento ${tag}? Esta ação não pode ser desfeita.`,
      )
    )
      return;
    setIsDeleting(true);
    const result = await deleteInstrument({ id });
    if (result.status === "error") {
      window.alert(result.message);
      setIsDeleting(false);
      return;
    }
    router.push("/instrumentos");
    router.refresh();
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={isDeleting}
      aria-label={`Excluir instrumento ${tag}`}
      onClick={handleDelete}
    >
      {isDeleting ? "Excluindo…" : "Excluir"}
    </Button>
  );
}
