"use client";

import { useTranslations } from "next-intl";

import { useCountdown } from "@/modules/dashboard/hooks/useCountdown";

const pad = (value: number | undefined) => (value === undefined ? "--" : String(value).padStart(2, "0"));

/** การ์ดนับถอยหลังถึงวันสอบจริง (หน้า login) */
export function ExamCountdownCard({ title, track, examAt }: { title: string; track: string; examAt: string | null }) {
  const landing = useTranslations("landing");
  const countdown = useCountdown(examAt);
  const tile = "rounded-md bg-[var(--tile-background)] py-2 text-xs font-bold tabular-nums text-[var(--foreground)]";
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5">
      <p className="text-[9px] text-[var(--muted)]">{title}</p>
      <p className="mt-1 min-h-[2.6em] text-[9px] leading-[1.3] text-[var(--muted)]">{track}</p>
      <strong className="mt-2 block text-2xl tabular-nums text-[#8e82ff]">{countdown ? countdown.days : "--"} <small className="text-[10px] text-[var(--muted)]">{landing("days")}</small></strong>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <span className={tile}>{pad(countdown?.hours)}<small className="block text-[9px] font-normal text-[var(--muted)]">{landing("hours")}</small></span>
        <span className={tile}>{pad(countdown?.minutes)}<small className="block text-[9px] font-normal text-[var(--muted)]">{landing("minutes")}</small></span>
        <span className={tile}>{pad(countdown?.seconds)}<small className="block text-[9px] font-normal text-[var(--muted)]">{landing("seconds")}</small></span>
      </div>
    </div>
  );
}
