"use client";

import Link from "next/link";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import type { DashboardData } from "@/modules/dashboard/types/dashboard.types";
import { formatAttemptTitle } from "@/modules/exam/utils/attempt-title";

/** เกณฑ์ผ่าน (ร้อยละ) ตรงกับหน้าผลสอบและประวัติ */
const PASS_PERCENT = 60;

type Point = DashboardData["scoreTrend"][number];

/**
 * แนวโน้มคะแนน: แท่งละ 1 รอบที่ส่งแล้ว (7 รอบล่าสุด เก่า → ใหม่) สูงตามคะแนน %
 * เส้นประ = เกณฑ์ผ่าน สีเขียว/แดง = ผ่าน/ไม่ผ่าน (มีไอคอน ✓/✕ คู่กันเสมอ) วางเมาส์ดูรายละเอียด กดเพื่อเปิดผลสอบ
 */
export function ScoreTrendCard({ points }: { points: Point[] }) {
  const t = useTranslations("dashboard");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [hovered, setHovered] = useState<number | null>(null);
  const dateLocale = locale === "th" ? "th-TH" : "en-GB";

  const latest = points.at(-1);
  const previous = points.at(-2);
  const average = points.length ? Math.round(points.reduce((sum, point) => sum + point.score, 0) / points.length) : 0;
  const change = latest && previous ? Math.round(latest.score - previous.score) : null;
  const formatDay = (iso: string) => new Date(iso).toLocaleDateString(dateLocale, { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });
  const formatTime = (iso: string) => new Date(iso).toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

  return (
    <div className="app-panel p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold">{t("scoreTrend")}</h2>
          <p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("trendSubtitle", { count: points.length })}</p>
        </div>
        <Link href={`/${locale}/history`} className="shrink-0 text-xs font-semibold text-[var(--primary-bright)]">{t("trendViewHistory")} →</Link>
      </div>

      {points.length === 0 ? (
        <p className="mt-8 rounded-lg bg-[var(--surface-raised)] p-5 text-center text-xs text-[var(--muted)] font-medium">{t("noTrend")}</p>
      ) : (
        <>
          {/* สรุปสั้น ๆ ให้รู้ทันทีว่าดีขึ้นหรือแย่ลง */}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-[var(--surface-raised)] px-2 py-2"><p className="text-[12px] text-[var(--muted)] font-medium">{t("trendLatest")}</p><p className="mt-0.5 text-base font-bold tabular-nums">{Math.round(latest!.score)}%</p></div>
            <div className="rounded-lg bg-[var(--surface-raised)] px-2 py-2"><p className="text-[12px] text-[var(--muted)] font-medium">{t("trendAverage", { count: points.length })}</p><p className="mt-0.5 text-base font-bold tabular-nums">{average}%</p></div>
            <div className="rounded-lg bg-[var(--surface-raised)] px-2 py-2"><p className="text-[12px] text-[var(--muted)] font-medium">{t("trendChange")}</p><p className={`mt-0.5 text-base font-bold tabular-nums ${change === null || change === 0 ? "" : change > 0 ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{change === null ? "–" : change > 0 ? `▲ ${change}` : change < 0 ? `▼ ${Math.abs(change)}` : "0"}</p></div>
          </div>

          {/* กราฟ: แกน 0–100% เส้นประเกณฑ์ผ่าน */}
          <div className="mt-5 flex gap-2">
            {/* แกนคะแนน: 0 / เกณฑ์ผ่าน / 100 */}
            <div className="relative h-36 w-8 shrink-0 text-right text-[12px] tabular-nums text-[var(--muted)] font-medium" aria-hidden>
              <span className="absolute right-0 top-0 -translate-y-1/2">100%</span>
              <span className="absolute right-0 translate-y-1/2 font-semibold text-[var(--warning)]" style={{ bottom: `${PASS_PERCENT}%` }}>{PASS_PERCENT}%</span>
              <span className="absolute bottom-0 right-0 translate-y-1/2">0%</span>
            </div>
            <div className="relative h-36 flex-1">
              <div className="absolute inset-x-0 top-0 border-t border-[var(--border)]" aria-hidden />
              <div className="absolute inset-x-0 top-1/2 border-t border-[var(--border)]" aria-hidden />
              <div className="absolute inset-x-0 bottom-0 border-t border-[var(--border)]" aria-hidden />
              <div className="absolute inset-0 flex items-end gap-2">
                {points.map((point, index) => {
                  const passed = point.score >= PASS_PERCENT;
                  const title = formatAttemptTitle(tCommon, point);
                  const label = `${title} · ${formatDay(point.completedAt)} ${formatTime(point.completedAt)} · ${t("trendCorrect", { correct: point.correctAnswers, total: point.questionCount })} · ${Math.round(point.score)}% · ${passed ? t("trendPassed") : t("trendFailed")}`;
                  return (
                    <Link
                      key={point.id}
                      href={`/${locale}/exam/${point.id}/result`}
                      aria-label={label}
                      onMouseEnter={() => setHovered(index)}
                      onMouseLeave={() => setHovered(null)}
                      onFocus={() => setHovered(index)}
                      onBlur={() => setHovered(null)}
                      className="group relative flex h-full flex-1 flex-col items-center justify-end"
                    >
                      <span className="mb-1 text-[12px] font-semibold tabular-nums text-[var(--foreground)]">{Math.round(point.score)}%</span>
                      <div className={`w-full max-w-9 rounded-t-[4px] transition group-hover:opacity-80 ${passed ? "bg-[var(--success)]" : "bg-[var(--danger)]"}`} style={{ height: `${Math.max(point.score, 1.5)}%` }} />
                      {hovered === index ? (
                        <div role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 w-52 -translate-x-1/2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-2.5 text-left text-[13px] shadow-[0_8px_24px_rgba(0,0,0,0.25)]">
                          <p className="font-semibold text-[var(--foreground)]">{title}</p>
                          <p className="mt-0.5 text-[var(--muted)] font-medium">{formatDay(point.completedAt)} · {formatTime(point.completedAt)}</p>
                          <p className="mt-1 text-[var(--foreground)]">{t("trendCorrect", { correct: point.correctAnswers, total: point.questionCount })} · <strong>{Math.round(point.score)}%</strong></p>
                          <p className={`mt-0.5 font-semibold ${passed ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{passed ? `✓ ${t("trendPassed")}` : `✕ ${t("trendFailed")}`}</p>
                        </div>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
              <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-[var(--warning)]" style={{ bottom: `${PASS_PERCENT}%` }} aria-hidden />
            </div>
          </div>

          {/* แกนเวลา: วันที่ + เวลาที่ส่งของแต่ละรอบ */}
          <div className="ml-10 mt-1.5 flex gap-2">
            {points.map((point) => (
              <div key={point.id} className="flex-1 text-center text-[11px] leading-tight text-[var(--muted)] font-medium">
                <span className="block">{formatDay(point.completedAt)}</span>
                <span className="block tabular-nums">{formatTime(point.completedAt)}</span>
              </div>
            ))}
          </div>

          {/* คำอธิบายสัญลักษณ์ */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[var(--muted)] font-medium">
            <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm bg-[var(--success)]" />✓ {t("trendPassed")}</span>
            <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm bg-[var(--danger)]" />✕ {t("trendFailed")}</span>
            <span className="flex items-center gap-1.5"><span className="inline-block w-4 border-t-2 border-dashed border-[var(--warning)]" />{t("trendPassLine", { percent: PASS_PERCENT })}</span>
            <span>{t("trendHint")}</span>
          </div>
        </>
      )}
    </div>
  );
}
