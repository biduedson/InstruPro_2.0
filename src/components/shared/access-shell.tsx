import type { ReactNode } from "react";
import { AccessBrand } from "./access-brand";
import { ThemeToggle } from "./theme-toggle";

export function AccessShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <AccessBrand />
          <ThemeToggle variant="outline" />
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-5 px-5 py-8 sm:px-8">
        {children}
      </div>
    </main>
  );
}
