import Image from "next/image";
import { Download, QrCode } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getPublicSupabaseEnvironment } from "@/lib/env";
import { generateInstrumentQr } from "../_lib/instrument-qr";

type Props = { id: string; tag: string };

export async function InstrumentQrCard({ id, tag }: Props) {
  const { NEXT_PUBLIC_SITE_URL } = getPublicSupabaseEnvironment();
  const qr = await generateInstrumentQr(id, NEXT_PUBLIC_SITE_URL).catch(
    () => null,
  );
  if (!qr)
    return <p role="alert">Não foi possível gerar o QR Code desta ficha.</p>;
  const { url, png } = qr;

  return (
    <Card aria-labelledby="instrument-qr-title">
      <CardHeader>
        <CardTitle>
          <h2
            id="instrument-qr-title"
            className="flex items-center gap-2 font-semibold"
          >
            <QrCode aria-hidden="true" size={18} /> QR Code do instrumento
          </h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-4">
        <Image
          src={png}
          unoptimized
          width={176}
          height={176}
          className="rounded-md bg-white"
          alt={"QR Code para abrir a ficha do instrumento " + tag}
        />
        <div className="min-w-0 space-y-3">
          <p className="text-sm">
            Escaneie para acessar a ficha, o histórico e a próxima calibração. É
            necessário ter acesso ao instrumento.
          </p>
          {["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && (
            <p className="text-sm text-muted-foreground">
              A URL está em localhost. Para escanear em outro aparelho, use um
              endereço do CalibSys acessível nesse aparelho.
            </p>
          )}
          <Button
            variant="outline"
            render={<a href={png} download={"instrumento-" + id + ".png"} />}
          >
            <Download aria-hidden="true" /> Baixar QR Code
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
