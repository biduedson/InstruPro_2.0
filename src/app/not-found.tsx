import Link from "next/link";
import { ArrowLeft, FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="mx-auto grid min-h-[55svh] w-full max-w-lg place-items-center p-4">
      <Card className="w-full">
        <CardHeader>
          <FileQuestion className="size-7 text-primary" aria-hidden="true" />
          <CardTitle><h1>Página não encontrada</h1></CardTitle>
          <CardDescription>Confira o endereço ou volte ao seu workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button render={<Link href="/" />}><ArrowLeft aria-hidden="true" /> Voltar ao workspace</Button>
        </CardContent>
      </Card>
    </div>
  );
}
