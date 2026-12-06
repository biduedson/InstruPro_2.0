import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "InstruPro 2.0",
  description: "Gestão de instrumentos e calibrações.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
