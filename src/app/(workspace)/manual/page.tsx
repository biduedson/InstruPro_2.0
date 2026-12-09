import type { Metadata } from "next";
import { ManualContent } from "./_components/manual-content";

export const metadata: Metadata = {
  title: "Manual técnico | InstruPro 2.0",
  description: "Manual de operação, critérios de calibração e limitações técnicas do InstruPro 2.0.",
};

export default function ManualPage() {
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">INSTRUPRO 2.0</p>
          <h1>Manual técnico</h1>
          <p className="dashboard-subtitle">Orientações de operação e critérios de avaliação.</p>
        </div>
      </div>
      <ManualContent />
    </div>
  );
}
