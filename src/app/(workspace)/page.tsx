import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getUserProfile } from "@/lib/profile";
import { getInstrumentScopes } from "./instrumentos/_lib/instrument-scopes";
import { getDashboardData } from "./_lib/dashboard-data";
import { Dashboard } from "./_components/dashboard";

export const metadata: Metadata = {
  title: "Dashboard | CalibSys",
  description: "Visão gerencial dos instrumentos e vencimentos de calibração.",
};

type Props = { searchParams: Promise<{ unidade?: string; escopo?: string }> };

export default async function DashboardPage({ searchParams }: Props) {
  const { unidade, escopo } = await searchParams;
  const [units, profile] = await Promise.all([
    getInstrumentScopes(),
    getUserProfile(),
  ]);
  const unit = units?.find((entry) => entry.id === unidade);
  if (unidade !== undefined && !unit?.canEdit) notFound();

  const data = await getDashboardData(unit?.id);
  const scope = unit?.id ?? (escopo === "pessoal" ? "personal" : null);
  return (
    <Dashboard
      data={data}
      scope={scope}
      canViewReports={unit?.canManage ?? profile?.role === "admin"}
    />
  );
}
