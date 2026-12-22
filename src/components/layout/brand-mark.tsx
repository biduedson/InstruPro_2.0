import Image from "next/image";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2.5 text-current">
      <Image
        src="/calibsys-emblem.png"
        alt=""
        width={38}
        height={38}
        className={compact ? "size-8 shrink-0" : "size-[38px] shrink-0"}
      />
      <span>
        <span className="block text-lg leading-none font-extrabold tracking-tight">
          CalibSys
        </span>
        {!compact && (
          <span className="mt-1 block whitespace-nowrap font-mono text-[9px] leading-tight opacity-80">
            GESTÃO DE CALIBRAÇÃO
          </span>
        )}
      </span>
    </span>
  );
}
