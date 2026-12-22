import Image from "next/image";
import { Gauge } from "lucide-react";
import { AccessBrand } from "@/components/shared/access-brand";

export function LoginBackground() {
  return (
    <aside aria-label="Sobre o CalibSys"
      className="hidden min-w-0 flex-col justify-between gap-10 bg-linear-[107deg,#102b3a,#174b5d_82%] px-8 py-9 text-white dark:bg-linear-[107deg,#102632,#16394c_82%] lg:flex xl:px-12 xl:py-11">
      <AccessBrand />
      <div className="w-full max-w-[590px] space-y-4 self-center">
        <p className="flex items-center gap-2 font-mono text-xs uppercase text-[#a5edd8]">
          <Gauge className="size-4" aria-hidden="true" /> Gestão metrológica
        </p>
        <p className="max-w-2xl text-[clamp(1.8rem,3.8vw,3.5rem)] leading-tight font-extrabold tracking-tight">
          Controle de calibração, sem perder o prazo.
        </p>
        <p className="text-sm text-[#c3d5dd] lg:text-base">Instrumentos, planejamento e certificados em um só lugar.</p>
        <div className="overflow-hidden rounded-xl border border-[#345767] bg-[#102d3d]">
          <Image src="/login/measurement-light.svg" alt="" width={590} height={290} className="h-auto w-full dark:hidden" unoptimized />
          <Image src="/login/measurement-dark.svg" alt="" width={590} height={290} className="hidden h-auto w-full dark:block" unoptimized />
        </div>
      </div>
      <p className="font-mono text-xs text-[#c3d5dd]">Instrumentação / Calibração / Rastreabilidade</p>
    </aside>
  );
}
