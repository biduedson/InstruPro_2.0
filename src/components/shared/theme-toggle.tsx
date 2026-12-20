"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

const themeChangeEvent = "instrupro-theme-change";

function subscribe(onChange: () => void): () => void {
  window.addEventListener(themeChangeEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(themeChangeEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function isDarkTheme(): boolean {
  return window.localStorage.getItem("theme") === "dark";
}

function serverTheme(): boolean {
  return false;
}

export function ThemeToggle({ variant = "ghost" }: { variant?: "ghost" | "outline" }) {
  const isDark = useSyncExternalStore(subscribe, isDarkTheme, serverTheme);
  const label = `Mudar para tema ${isDark ? "claro" : "escuro"}`;

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  function toggleTheme() {
    window.localStorage.setItem("theme", isDark ? "light" : "dark");
    window.dispatchEvent(new Event(themeChangeEvent));
  }

  return (
    <Button type="button" variant={variant} size="icon" aria-label={label} title={label} aria-pressed={isDark} onClick={toggleTheme}>
      {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  );
}
