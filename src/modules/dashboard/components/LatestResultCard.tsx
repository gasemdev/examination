"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

import type { DashboardData } from "@/modules/dashboard/types/dashboard.types";
import { formatAttemptTitle } from "@/modules/exam/utils/attempt-title";

/** เกณฑ์ผ่าน (ร้อยละ) ตรงกับหน้าผลสอบ */
const PASS_PERCENT = 60;

/** ผลสอบล่าสุด: ข้อถูก/ทั้งหมด, ร้อยละ, ผ่าน/ไม่ผ่าน และแถบคะแนนเทียบเกณฑ์ผ่าน */
export function LatestResultCard({ attempt }: { attempt: DashboardData["recentAttempts"][number] | undefined }) {
  const t = useTranslations("dashboard");
  const tCommon = useTranslations("common");
  const locale = useLocale();

  return (
    <div className="app-panel p-6">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div><h2 className="font-bold">{t("recentResults")}</h2><p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("latestSummary")}</p></div>
        <Link href={`/${locale}/history`} className="shrink-0 text-xs font-semibold text-[var(--primary-bright)]">{t("trendViewHistory")} →</Link>
      </div>
      {attempt ? (() => {
        const score = attempt.score ?? 0;
        const passed = score >= PASS_PERCENT;
        const completedAt = new Date(attempt.completedAt);
        const dateText = completedAt.toLocaleString(locale === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
        return (
          <Link href={`/${locale}/exam/${attempt.id}/result`} className="block rounded-xl bg-[var(--surface-raised)] p-4 transition hover:ring-1 hover:ring-[var(--primary-bright)]">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{formatAttemptTitle(tCommon, { ...attempt, title: attempt.examTitle })}</p>
                <p className="mt-1 text-xs text-[var(--muted)] font-medium">{dateText}</p>
                <span className={`mt-2 inline-block rounded-md px-2 py-0.5 text-[13px] font-bold ${passed ? "bg-[rgba(143,227,77,0.16)] text-[var(--success)]" : "bg-[rgba(242,100,118,0.14)] text-[var(--danger)]"}`}>{passed ? `✓ ${t("trendPassed")}` : `✕ ${t("trendFailed")}`}</span>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-2xl font-bold tabular-nums">{attempt.correctAnswers}<span className="text-sm font-medium text-[var(--muted)]">/{attempt.questionCount}</span></p>
                <p className="text-xs text-[var(--muted)] font-medium">{t("scorePercent", { percent: Math.round(score) })}</p>
              </div>
            </div>
            {/* แถบคะแนน พร้อมขีดเกณฑ์ผ่าน */}
            <div className="relative mt-4 h-2 rounded-full bg-[var(--tile-background)]">
              <div className={`h-full rounded-full ${passed ? "bg-[var(--success)]" : "bg-[var(--danger)]"}`} style={{ width: `${Math.min(score, 100)}%` }} />
              <div className="absolute -top-1 h-4 border-l-2 border-dashed border-[var(--warning)]" style={{ left: `${PASS_PERCENT}%` }} title={t("trendPassLine", { percent: PASS_PERCENT })} />
            </div>
            <div className="relative mt-1.5 h-4 text-[12px] text-[var(--muted)] font-medium"><span className="absolute left-0">0%</span><span className="absolute -translate-x-1/2 whitespace-nowrap font-semibold text-[var(--warning)]" style={{ left: `${PASS_PERCENT}%` }}>{t("trendPassLine", { percent: PASS_PERCENT })}</span><span className="absolute right-0">100%</span></div>
            <p className="mt-3 text-right text-xs font-semibold text-[var(--primary-bright)]">{t("viewResult")} →</p>
          </Link>
        );
      })() : <p className="rounded-xl bg-[var(--surface-raised)] p-5 text-sm text-[var(--muted)] font-medium">{t("noResults")}</p>}
    </div>
  );
}
