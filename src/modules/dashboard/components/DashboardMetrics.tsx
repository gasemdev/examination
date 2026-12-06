"use client";

import { useTranslations } from "next-intl";

import type { DashboardData } from "@/modules/dashboard/types/dashboard.types";

export function DashboardMetrics({ stats }: { stats: DashboardData["stats"] }) {
  const t = useTranslations("dashboard");
  const metrics = [
    [t("completedExams"), stats.completedAttempts, ""],
    [t("passedExams"), stats.passedAttempts, ""],
    [t("highestScore"), stats.highestScore, "%"],
  ];

  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {metrics.map(([label, value, suffix]) => (
        <div key={label} className="app-panel flex min-h-[96px] flex-col justify-center p-5">
          <p className="text-xs text-[var(--muted)] font-medium">{label}</p>
          <p className="mt-3 text-2xl font-bold">{value} <span className="text-xs font-medium text-[var(--muted)]">{suffix}</span></p>
        </div>
      ))}
    </section>
  );
}

/** สัดส่วนรอบที่ผ่านเกณฑ์ / ไม่ผ่าน จากรอบที่ส่งแล้วทั้งหมด */
export function PassRate({ stats }: { stats: DashboardData["stats"] }) {
  const t = useTranslations("dashboard");
  const failed = stats.completedAttempts - stats.passedAttempts;
  const ring = stats.completedAttempts
    ? `conic-gradient(var(--success) 0 ${stats.passRate}%, var(--danger) ${stats.passRate}% 100%)`
    : "conic-gradient(var(--surface-soft) 0 100%)";

  return (
    <div className="app-panel flex min-h-[258px] items-center justify-center gap-5 p-5">
      <div className="grid size-24 place-items-center rounded-full" style={{ background: ring }}><div className="grid size-16 place-items-center rounded-full bg-[var(--surface)]"><strong className="text-sm">{stats.passRate}%</strong></div></div>
      <div className="space-y-2 text-xs text-[var(--muted)] font-medium"><p><span className="mr-2 inline-block size-2 rounded-full bg-[var(--success)]" />{t("passedExams")} {stats.passedAttempts}</p><p><span className="mr-2 inline-block size-2 rounded-full bg-[var(--danger)]" />{t("failedExams")} {failed}</p></div>
    </div>
  );
}
