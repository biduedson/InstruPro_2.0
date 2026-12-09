import Image from "next/image";

export function BrandMark() {
  return (
    <Image
      src="/logo-calibsys.png"
      alt="CalibSys — Calibração, Instrumentação, Precisão"
      width={2086}
      height={754}
      className="h-auto w-full"
      preload
    />
  );
}
