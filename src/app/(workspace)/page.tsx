import type { Metadata } from "next";
import { getDashboardData } from "./_lib/dashboard-data";
import { Dashboard } from "./_components/dashboard";

export const metadata: Metadata = {
  title: "Dashboard | InstruPro 2.0",
  description: "Visão gerencial dos instrumentos e vencimentos de calibração.",
};

export default async function DashboardPage() {
  const data = await getDashboardData();

  return <Dashboard data={data} />;
}
