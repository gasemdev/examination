"use client";

import { MoonFilled, SunFilled } from "@ant-design/icons";
import { useSyncExternalStore } from "react";

const themeKey = "examio-theme";

type Theme = "dark" | "light";

// ธีมจริงอยู่ที่ <html data-theme> (สคริปต์ใน layout ตั้งไว้ก่อนหน้าแสดงผล)
// ใช้ useSyncExternalStore: ตอน hydrate ใช้ค่าเดียวกับฝั่ง server ("dark") แล้วค่อยสลับเป็นค่าจริง จึงไม่เกิด hydration mismatch
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

const getTheme = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");
const getServerTheme = (): Theme => "dark";

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getTheme, getServerTheme);

  function toggleTheme() {
    const nextTheme: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem(themeKey, nextTheme);
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
      className="grid size-9 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--warning)] transition hover:border-[var(--primary-bright)]"
    >
      {theme === "dark" ? <SunFilled /> : <MoonFilled />}
    </button>
  );
}
