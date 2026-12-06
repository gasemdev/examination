"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { DashboardHeader } from "@/modules/dashboard/components/DashboardHeader";
import { formatAttemptTitle } from "@/modules/exam/utils/attempt-title";
import { useAttemptResult } from "@/modules/exam/hooks/useAttemptResult";

/** หน้าเฉลยละเอียด: ดูทีละข้อ + แผนที่ข้อ กรองได้ทั้งหมด/ตอบผิด/ตอบถูก */
export function ExamReviewScreen() {
  const t = useTranslations("result");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const params = useParams<{ id: string }>();
  const { data, error } = useAttemptResult(params.id);
  const [answerFilter, setAnswerFilterState] = useState<"all" | "incorrect" | "correct">("all");
  const [reviewIndex, setReviewIndex] = useState(0);

  function setAnswerFilter(filter: "all" | "incorrect" | "correct") {
    setAnswerFilterState(filter);
    setReviewIndex(0);
  }

  if (!data) {
    return <main className="grid min-h-screen place-items-center bg-[var(--background)] text-sm text-[var(--muted)] font-medium">{error ? t("loadError") : t("loading")}</main>;
  }

  const { result } = data;
  const filteredAnswers = data.answers.filter((answer) => answerFilter === "all" || (answerFilter === "correct" ? answer.isCorrect : answer.isCorrect === false));
  const reviewAnswer = filteredAnswers[Math.min(reviewIndex, filteredAnswers.length - 1)];

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <DashboardHeader />
      <div className="mx-auto w-full max-w-[1050px] space-y-4 px-4 py-8 sm:px-6 md:py-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-xs text-[var(--muted)] font-medium">{formatAttemptTitle(tCommon, data.exam)}</p><h1 className="mt-1 text-lg font-bold">🔍 {t("reviewTitle")}</h1><p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("reviewDescription")}</p></div>
          <Link href={`/${locale}/exam/${params.id}/result`} className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-semibold transition hover:bg-[var(--surface-raised)]">← {t("backToResult")}</Link>
        </div>
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mt-3 flex gap-2"><button type="button" onClick={() => setAnswerFilter("all")} className={`rounded-md px-3 py-2 text-[12px] font-bold ${answerFilter === "all" ? "bg-[var(--primary)] text-white" : "bg-[var(--surface-raised)] text-[var(--muted)] font-medium"}`}>{t("allAnswers")} ({data.answers.length})</button><button type="button" onClick={() => setAnswerFilter("incorrect")} className={`rounded-md px-3 py-2 text-[12px] font-bold ${answerFilter === "incorrect" ? "bg-[var(--danger)] text-white" : "bg-[var(--surface-raised)] text-[var(--muted)] font-medium"}`}>{t("wrongAnswers")} ({result.incorrectAnswers})</button><button type="button" onClick={() => setAnswerFilter("correct")} className={`rounded-md px-3 py-2 text-[12px] font-bold ${answerFilter === "correct" ? "bg-[var(--success)] text-[#15200f]" : "bg-[var(--surface-raised)] text-[var(--muted)] font-medium"}`}>{t("correctAnswers")} ({result.correctAnswers})</button></div>
          {reviewAnswer ? <article className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-4 text-xs">
            <div className="flex justify-between gap-2"><strong>{t("questionNumber", { number: reviewAnswer.order })} · {reviewAnswer.subject ?? t("unknownSubject")}</strong><span className={reviewAnswer.isCorrect ? "text-[var(--success)]" : reviewAnswer.selectedChoice ? "text-[var(--danger)]" : "text-[var(--muted)] font-medium"}>{reviewAnswer.isCorrect ? "✓" : reviewAnswer.selectedChoice ? "✕" : "–"}</span></div>
            <p className="mt-2 text-sm font-semibold leading-6">{reviewAnswer.question}</p>
            {reviewAnswer.selectedChoice ? <p className={`mt-3 rounded-md border px-3 py-2 ${reviewAnswer.isCorrect ? "border-[rgba(143,227,77,0.55)] bg-[rgba(143,227,77,0.1)] text-[var(--success)]" : "border-[rgba(242,100,118,0.55)] bg-[rgba(242,100,118,0.1)] text-[var(--danger)]"}`}>{reviewAnswer.isCorrect ? "✓" : "✕"} {t("yourAnswer")}: {reviewAnswer.selectedChoice.text}</p> : <p className="mt-3 rounded-md border border-[var(--border)] px-3 py-2 text-[var(--muted)] font-medium">– {t("notAnswered")}</p>}
            {reviewAnswer.correctChoice ? <p className="mt-2 rounded-md border border-[rgba(143,227,77,0.55)] bg-[rgba(143,227,77,0.1)] px-3 py-2 text-[var(--success)]">✓ {t("correctAnswer")}: {reviewAnswer.correctChoice.text}</p> : null}
            {reviewAnswer.explanation ? <div className="mt-3 rounded-md border-l-2 border-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2 text-[var(--warning-strong)]"><strong>💡 {t("explanation")}</strong><p className="mt-1 leading-5">{reviewAnswer.explanation}</p></div> : null}
            <div className="mt-4 flex items-center justify-between gap-3"><button type="button" onClick={() => setReviewIndex((index) => Math.max(index - 1, 0))} disabled={reviewIndex === 0} className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-semibold transition hover:border-[var(--primary-bright)] disabled:cursor-not-allowed disabled:opacity-40">← {t("previous")}</button><span className="text-[13px] text-[var(--muted)] font-medium">{reviewIndex + 1} / {filteredAnswers.length}</span><button type="button" onClick={() => setReviewIndex((index) => Math.min(index + 1, filteredAnswers.length - 1))} disabled={reviewIndex >= filteredAnswers.length - 1} className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-semibold transition hover:border-[var(--primary-bright)] disabled:cursor-not-allowed disabled:opacity-40">{t("next")} →</button></div>
          </article> : <p className="mt-3 rounded-lg border border-[var(--border)] p-4 text-center text-xs text-[var(--muted)] font-medium">{t("noAnswersInFilter")}</p>}
          {filteredAnswers.length > 0 ? <nav aria-label={t("questionMap")} className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-10">{filteredAnswers.map((answer, index) => { const active = index === reviewIndex; const tone = answer.isCorrect ? "border-[rgba(143,227,77,0.5)]! bg-[rgba(143,227,77,0.14)] text-[var(--success)]" : answer.selectedChoice ? "border-[rgba(242,100,118,0.5)]! bg-[rgba(242,100,118,0.14)] text-[var(--danger)]" : "border-transparent bg-[var(--surface-soft)] text-[var(--muted)] font-medium"; return <button type="button" key={answer.questionId} onClick={() => setReviewIndex(index)} aria-current={active ? "step" : undefined} aria-label={t("questionNumber", { number: answer.order })} className={`grid aspect-square place-items-center rounded-xl border text-xs font-bold transition ${tone} ${active ? "border-2 border-[#4c8dff]! text-[var(--foreground)]" : ""}`}>{answer.order}</button>; })}</nav> : null}
        </section>
      </div>
    </div>
  );
}
