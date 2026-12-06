"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DashboardHeader } from "@/modules/dashboard/components/DashboardHeader";
import { formatAttemptTitle } from "@/modules/exam/utils/attempt-title";
import { useAttemptResult } from "@/modules/exam/hooks/useAttemptResult";


/** เวลาที่ใช้ทำ: mm:ss หรือ h:mm:ss */
function formatElapsed(startedAt: string, completedAt: string | null) {
  if (!completedAt) return "--:--";
  const total = Math.max(0, Math.round((new Date(completedAt).getTime() - new Date(startedAt).getTime()) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function ExamResultScreen() {
  const t = useTranslations("result");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const params = useParams<{ id: string }>();
  const { data, error } = useAttemptResult(params.id);
  const router = useRouter();
  const [startingRetake, setStartingRetake] = useState(false);
  const [startingSubjectId, setStartingSubjectId] = useState<number | null>(null);

  // ฝึกเพิ่ม: เริ่มฝึกรายวิชานั้นรอบใหม่ทันที สุ่มข้อจากทุกชุดในสายเดียวกัน จำนวนข้อเท่ากับในผลนี้ (ไม่เกิน 100)
  async function practiceSubjectAgain(subjectId: number, count: number, tracks: string[]) {
    if (startingSubjectId !== null) return;
    setStartingSubjectId(subjectId);
    try {
      const response = await fetch("/api/attempts", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "subject", subjectId, count: Math.min(Math.max(count, 1), 100), track: tracks[0] ?? "ADMINISTRATION" }),
      });
      if (!response.ok) throw new Error("practice");
      const attempt = (await response.json()) as { id: number };
      router.push(`/${locale}/exam/${attempt.id}`);
    } catch (error) {
      console.error(error);
      setStartingSubjectId(null);
    }
  }

  // ทำข้อสอบใหม่อีกครั้ง: เริ่มรอบใหม่ประเภทเดียวกัน (ฝึกจะสุ่มข้อใหม่ / สอบจริงเริ่มจับเวลาใหม่)
  async function retake() {
    if (startingRetake) return;
    setStartingRetake(true);
    try {
      const response = await fetch(`/api/attempts/${params.id}/retake`, { method: "POST", credentials: "include" });
      if (!response.ok) throw new Error("retake");
      const attempt = (await response.json()) as { id: number };
      router.push(`/${locale}/exam/${attempt.id}`);
    } catch (error) {
      console.error(error);
      setStartingRetake(false);
    }
  }

  if (!data) {
    return <main className="grid min-h-screen place-items-center bg-[var(--background)] text-sm text-[var(--muted)] font-medium">{error ? t("loadError") : t("loading")}</main>;
  }

  const { result } = data;
  const passed = (result.score ?? 0) >= 60;
  const answeredPercent = result.totalQuestions ? Math.round((result.answeredQuestions / result.totalQuestions) * 100) : 0;
  const subjectStats = data.subjectStats;

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <DashboardHeader />
      <div className="mx-auto w-full max-w-[1050px] space-y-4 px-4 py-8 sm:px-6 md:py-12">
        {result.submitReason === "AWAY" || result.submitReason === "TIME_UP" ? <p role="status" className="rounded-xl border border-[rgba(245,170,58,0.45)] bg-[var(--warning-soft)] px-4 py-3 text-center text-sm font-semibold text-[var(--warning-strong)]">{result.submitReason === "AWAY" ? `🚪 ${t("autoSubmittedAway")}` : `⏰ ${t("autoSubmittedTimeUp")}`}</p> : null}
        <section className="rounded-xl border border-[var(--accent-panel-border)] bg-[var(--accent-panel)] p-6 text-center">
          <p className="text-xs text-[var(--muted-strong)]">{formatAttemptTitle(tCommon, data.exam)}</p>
          <h1 className={`mt-4 text-lg font-bold ${passed ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{passed ? "✓" : "✕"} {passed ? t("passed") : t("failed")}</h1>
          <p className="mt-3 text-4xl font-bold">{result.correctAnswers}<span className="text-base text-[var(--muted)] font-medium">/{result.totalQuestions}</span></p>
          <p className="mt-2 text-xs text-[var(--muted)] font-medium">{t("percent", { value: result.score ?? 0 })}</p>
          <p className="mt-5 text-xs text-[var(--muted-strong)]">📖 {t("encouragement")}</p>
          <div className="mt-6 grid grid-cols-4 gap-2 border-t border-white/10 pt-5 text-center">
            <div><strong className="block text-[var(--success)]">{result.correctAnswers}</strong><span className="text-[12px] text-[var(--muted)] font-medium">{t("correct")}</span></div>
            <div><strong className="block text-[var(--danger)]">{result.incorrectAnswers}</strong><span className="text-[12px] text-[var(--muted)] font-medium">{t("incorrect")}</span></div>
            <div><strong className="block text-[var(--warning)]">{result.unansweredQuestions}</strong><span className="text-[12px] text-[var(--muted)] font-medium">{t("unanswered")}</span></div>
            <div><strong className="block tabular-nums">{formatElapsed(result.startedAt, result.completedAt)}</strong><span className="text-[12px] text-[var(--muted)] font-medium">{t("time")}</span></div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2 text-[12px]">
            <div className="rounded-lg border border-[rgba(143,227,77,0.2)] bg-[rgba(143,227,77,0.12)] p-3">{t("answeredProgress", { answered: result.answeredQuestions, total: result.totalQuestions })}<strong className="mt-1 block text-[var(--success)]">✓ {answeredPercent}%</strong></div>
            <div className="rounded-lg border border-[rgba(242,100,118,0.2)] bg-[rgba(242,100,118,0.12)] p-3">{t("unansweredProgress", { count: result.unansweredQuestions })}<strong className="mt-1 block text-[var(--danger)]">✕ {result.unansweredQuestions ? Math.round((result.unansweredQuestions / result.totalQuestions) * 100) : 0}%</strong></div>
          </div>
        </section>
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-bold">🟠 {t("answerSummary")}</h2>
          <p className="mt-1 text-[12px] text-[var(--muted)] font-medium">{t("answerSummaryDescription")}</p>
          <div className="mt-5 grid items-center gap-8 sm:grid-cols-[190px_1fr]"><div className="mx-auto size-40 rounded-full" style={{ background: `conic-gradient(var(--success) 0 ${result.totalQuestions ? result.correctAnswers / result.totalQuestions * 100 : 0}%, var(--danger) ${result.totalQuestions ? result.correctAnswers / result.totalQuestions * 100 : 0}% 100%)` }} /><div className="space-y-3 text-sm"><p className="flex items-center justify-between rounded-lg bg-[var(--surface-raised)] px-4 py-3"><span><span className="mr-2 inline-block size-2 rounded-full bg-[var(--success)]" />{t("correct")}</span><strong>{result.correctAnswers} {t("questionsUnit")}</strong></p><p className="flex items-center justify-between rounded-lg bg-[var(--surface-raised)] px-4 py-3"><span><span className="mr-2 inline-block size-2 rounded-full bg-[var(--danger)]" />{t("incorrect")}</span><strong>{result.incorrectAnswers} {t("questionsUnit")}</strong></p></div></div>
        </section>
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-bold">📊 {t("subjectSummary")}</h2><p className="mt-1 text-[12px] text-[var(--muted)] font-medium">{t("subjectSummaryDescription")}</p>
          <div className="mt-6 space-y-4 rounded-lg bg-[linear-gradient(to_right,transparent_0%,transparent_calc(25%_-_1px),rgba(152,153,168,0.12)_25%,transparent_calc(25%_+_1px),transparent_calc(50%_-_1px),rgba(152,153,168,0.12)_50%,transparent_calc(50%_+_1px),transparent_calc(75%_-_1px),rgba(152,153,168,0.12)_75%,transparent_calc(75%_+_1px),transparent_calc(100%_-_1px),rgba(152,153,168,0.12)_100%)] pb-2">{Object.entries(subjectStats).map(([subject, stats]) => { const percent = Math.round(stats.correct / stats.total * 100); return <div key={subject} className="grid grid-cols-[100px_1fr_70px] items-center gap-3 text-xs"><span className="truncate text-right text-[var(--muted)] font-medium">{subject}</span><div className="h-2 overflow-hidden rounded-full bg-[var(--surface-soft)]"><div className={`h-full rounded-full ${percent >= 60 ? "bg-[var(--success)]" : percent > 0 ? "bg-[var(--warning)]" : "bg-[var(--danger)]"}`} style={{ width: `${percent}%` }} /></div><span className="text-[var(--muted)] font-medium">{stats.correct}/{stats.total} · {percent}%</span></div>; })}<div className="ml-[103px] flex justify-between text-[12px] text-[var(--muted)] font-medium"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div></div>
        </section>
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-bold">🟨 {t("improvementTitle")}</h2><p className="mt-1 text-[12px] text-[var(--muted)] font-medium">{t("improvementDescription")}</p>
          <div className="mt-4 space-y-3">{Object.entries(subjectStats).map(([subject, stats]) => { const percent = Math.round(stats.correct / stats.total * 100); return <div key={subject}><div className="flex items-center gap-2 text-[12px]"><span className="min-w-0 flex-1 truncate">{subject}</span><span className="text-[var(--muted)] font-medium">{stats.correct}/{stats.total}</span><span className={percent >= 60 ? "text-[var(--success)]" : "text-[var(--danger)]"}>{percent}%</span><button type="button" onClick={() => void practiceSubjectAgain(stats.subjectId, stats.total, data.exam.tracks)} disabled={startingSubjectId !== null} className="rounded-md bg-[var(--warning)] px-2 py-1 text-[11px] font-bold text-[#241a0a] disabled:cursor-wait disabled:opacity-60">{startingSubjectId === stats.subjectId ? "…" : t("practiceMore")}</button></div><div className="mt-1 h-1.5 rounded-full bg-[var(--surface-soft)]"><div className={percent >= 60 ? "h-full rounded-full bg-[var(--success)]" : "h-full rounded-full bg-[var(--danger)]"} style={{ width: `${percent}%` }} /></div></div>; })}</div>
        </section>
        <div className="flex flex-wrap justify-center gap-4 pt-2"><Link href={`/${locale}/exam/${params.id}/review`} className="rounded-full bg-[linear-gradient(135deg,#4c8dff,#2563eb)] px-8 py-3.5 text-sm font-bold text-white shadow-[0_8px_28px_rgba(37,99,235,0.45)] transition hover:brightness-110">{t("detailedReview")}</Link><button type="button" onClick={() => void retake()} disabled={startingRetake} className="rounded-full border border-[var(--border)] px-8 py-3.5 text-sm font-bold text-[var(--foreground)] transition hover:bg-[var(--surface-raised)] disabled:cursor-wait disabled:opacity-60">{startingRetake ? t("startingRetake") : t("retakeNow")}</button></div>
        <div className="flex flex-wrap justify-center gap-3 pb-8 pt-2"><Link href={`/${locale}`} className="rounded-xl border border-[var(--border)] px-5 py-3 text-sm font-semibold text-[var(--foreground)] transition hover:bg-[var(--surface-raised)]">← {t("backDashboard")}</Link><Link href={`/${locale}/history`} className="rounded-xl border border-[var(--border)] px-5 py-3 text-sm font-semibold text-[var(--foreground)] transition hover:bg-[var(--surface-raised)]">📋 {t("viewHistory")}</Link></div>
      </div>
    </div>
  );
}
