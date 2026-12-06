"use client";

import { DownOutlined } from "@ant-design/icons";
import { useLocale } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { routing } from "@/i18n/routing";

export function LanguageSwitcher() {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  function changeLocale(nextLocale: string) {
    const segments = pathname.split("/");
    segments[1] = nextLocale;
    const query = searchParams.toString();
    router.replace(`${segments.join("/")}${query ? `?${query}` : ""}`);
  }

  return (
    <label className="relative flex items-center text-xs text-[var(--muted)] font-medium">
      <span className="sr-only">Language</span>
      {/* ซ่อนลูกศรของเบราว์เซอร์ (ชิดขอบเกินไป) แล้ววาดลูกศรเองโดยเว้นระยะจากขอบ */}
      <select
        value={locale}
        onChange={(event) => changeLocale(event.target.value)}
        className="appearance-none rounded-lg border border-[var(--border)] bg-[var(--surface)] py-1.5 pl-2.5 pr-7 text-[var(--foreground)] outline-none transition hover:border-[var(--primary-bright)] focus-visible:border-[var(--primary-bright)]"
      >
        {routing.locales.map((item) => (
          <option key={item} value={item}>{item.toUpperCase()}</option>
        ))}
      </select>
      <DownOutlined aria-hidden className="pointer-events-none absolute right-2.5 text-[11px] text-[var(--muted)] font-medium" />
    </label>
  );
}
