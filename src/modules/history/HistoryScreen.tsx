"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { ListPagination, usePageState } from "@/components/ui/Pagination";
import type { Paged } from "@/lib/pagination";
import { DashboardHeader } from "@/modules/dashboard/components/DashboardHeader";
import { formatAttemptTitle } from "@/modules/exam/utils/attempt-title";

type HistoryItem = {
  id: number;
  title: string;
  titleKind: "daily" | "randomExam" | "subject" | null;
  titleSubject: string | null;
  mode: "PRACTICE" | "EXAM";
  isSubjectPractice: boolean;
  isDaily: boolean;
  correctAnswers: number;
  totalQuestions: number;
  score: number;
  passed: boolean;
  submitReason: "MANUAL" | "TIME_UP" | "AWAY" | null;
  completedAt: string;
  durationSeconds: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** วันนี้ / เมื่อวาน / N วันก่อน (นับตามวันในปฏิทินของเครื่องผู้ใช้) */
function daysAgo(dateText: string) {
  const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((startOfDay(new Date()) - startOfDay(new Date(dateText))) / DAY_MS);
}

export function HistoryScreen() {
  const t = useTranslations("history");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [data, setData] = useState<Paged<HistoryItem> | null>(null);
  const { page, goToPage, listRef } = usePageState<HTMLElement>();
  const items = data?.items ?? null;
  const router = useRouter();

  // กลับหน้าก่อนหน้า ถ้าเปิดหน้านี้ตรง ๆ (ไม่มีหน้าก่อนในแอป) ให้ไปหน้าหลัก
  function goBack() {
    const cameFromApp = document.referrer.startsWith(window.location.origin);
    if (cameFromApp && window.history.length > 1) router.back();
    else router.push(`/${locale}`);
  }
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/history?page=${page}`, { credentials: "include" })
      .then((response) => {
        if (!response.ok) throw new Error("history");
        return response.json() as Promise<Paged<HistoryItem>>;
      })
      .then((result) => { if (!cancelled) setData(result); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [page]);

  function formatDay(dateText: string) {
    const days = daysAgo(dateText);
    if (days <= 0) return t("today");
    if (days === 1) return t("yesterday");
    if (days < 30) return t("daysAgo", { count: days });
    return new Date(dateText).toLocaleDateString(locale === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  function formatDuration(seconds: number) {
    if (seconds < 60) return t("underMinute");
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return t("minutes", { count: minutes });
    return t("hours", { value: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}` });
  }

  function modeLabel(item: HistoryItem) {
    if (item.isDaily) return { text: t("modeDaily"), className: "bg-[rgba(143,227,77,0.14)] text-[var(--success)]" };
    if (item.mode === "EXAM") return { text: t("modeExam"), className: "bg-[rgba(102,88,232,0.18)] text-[var(--primary-bright)]" };
    if (item.isSubjectPractice) return { text: t("modeSubject"), className: "bg-[rgba(76,141,255,0.16)] text-[var(--chip-blue-text)]" };
    return { text: t("modePractice"), className: "bg-[rgba(245,170,58,0.14)] text-[var(--warning)]" };
  }

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <DashboardHeader />
      <main className="mx-auto w-full max-w-[1225px] space-y-6 px-5 py-8 md:px-8 md:py-12">
        <div>
          <button type="button" onClick={goBack} className="mb-4 inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--muted)] transition hover:border-[var(--primary-bright)] hover:text-[var(--foreground)]">← {t("back")}</button>
          <h1 className="text-2xl font-bold md:text-3xl">📋 {t("title")}</h1>
          <p className="mt-2 text-sm text-[var(--muted)] font-medium">{t("description")}</p>
        </div>

        {items === null ? (
          <p className="app-panel p-6 text-center text-sm text-[var(--muted)] font-medium">{error ? t("loadError") : t("loading")}</p>
        ) : items.length === 0 ? (
          <div className="app-panel p-8 text-center"><p className="text-sm text-[var(--muted)] font-medium">{t("empty")}</p><Link href={`/${locale}#exams`} className="mt-4 inline-block rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white">{t("goToExams")}</Link></div>
        ) : (
          <>
          <section ref={listRef} className="app-panel scroll-mt-4 overflow-hidden">
            {/* หัวตาราง (จอกว้าง) */}
            <div className="hidden grid-cols-[110px_1fr_120px_150px_90px_80px] gap-4 border-b border-[var(--border)] px-6 py-4 text-xs font-semibold text-[var(--muted)] md:grid">
              <span>{t("colDate")}</span><span>{t("colSet")}</span><span>{t("colMode")}</span><span className="text-right">{t("colScore")}</span><span>{t("colResult")}</span><span className="text-right">{t("colTime")}</span>
            </div>
            <ul>
              {items.map((item) => {
                const mode = modeLabel(item);
                const percent = item.totalQuestions ? Math.round((item.correctAnswers / item.totalQuestions) * 100) : 0;
                return (
                  <li key={item.id} className="border-b border-[var(--border)] last:border-b-0">
                    <Link href={`/${locale}/exam/${item.id}/result`} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-5 py-4 text-sm transition hover:bg-[var(--surface-raised)] md:grid-cols-[110px_1fr_120px_150px_90px_80px] md:items-center md:gap-4 md:px-6">
                      <span className="order-3 text-xs text-[var(--muted)] font-medium md:order-none md:text-sm">{formatDay(item.completedAt)}</span>
                      <span className="order-1 min-w-0 truncate font-semibold md:order-none">{formatAttemptTitle(tCommon, item)}{item.submitReason === "AWAY" || item.submitReason === "TIME_UP" ? <span className="ml-2 text-xs font-normal text-[var(--warning)]" title={item.submitReason === "AWAY" ? t("autoAway") : t("autoTimeUp")}>{item.submitReason === "AWAY" ? "🚪" : "⏰"}</span> : null}</span>
                      <span className="order-4 md:order-none"><span className={`rounded-md px-2 py-1 text-xs font-semibold ${mode.className}`}>{mode.text}</span></span>
                      <span className="order-2 text-right font-bold md:order-none">{item.correctAnswers}/{item.totalQuestions} <span className="font-semibold text-[var(--muted)]">({percent}%)</span></span>
                      <span className={`order-5 flex items-center gap-2 text-xs md:order-none md:text-sm ${item.passed ? "text-[var(--success)]" : "text-[var(--danger)]"}`}><span className={`size-2 rounded-full ${item.passed ? "bg-[var(--success)]" : "bg-[var(--danger)]"}`} />{item.passed ? t("passed") : t("failed")}</span>
                      <span className="order-6 text-right text-xs text-[var(--muted)] font-medium md:order-none md:text-sm">{formatDuration(item.durationSeconds)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
          {data ? <ListPagination data={data} onChange={goToPage} /> : null}
          </>
        )}
      </main>
    </div>
  );
}
