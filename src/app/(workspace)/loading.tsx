import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function WorkspaceLoading() {
  return (
    <div
      className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4"
      aria-busy="true"
      aria-live="polite"
    >
      {Array.from({ length: 4 }).map((_, index) => (
        <Card key={index}>
          <CardHeader>
            <CardTitle>Carregando</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-semibold">--</p>
            <CardDescription>Aguarde...</CardDescription>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
