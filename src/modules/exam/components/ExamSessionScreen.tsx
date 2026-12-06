"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import type { Attempt, ExamQuestion } from "@/modules/exam/types/exam.types";
import { discardExamAttempt, saveAnswer, sendHeartbeat } from "@/modules/exam/services/exam.service";
import { useExamTimer } from "@/modules/exam/hooks/useExamTimer";
import { getAnswersByQuestion } from "@/modules/exam/utils/exam.utils";
import { formatAttemptTitle } from "@/modules/exam/utils/attempt-title";

/** ฝึกซ้อม: แยกแผนที่ข้อสอบตามหมวดเมื่อมีตั้งแต่กี่ข้อ */
const MIN_QUESTIONS_FOR_SECTIONS = 50;
/** ส่ง heartbeat ทุกกี่วินาทีระหว่างเปิดหน้าสอบจริง (ต้องสั้นกว่าเกณฑ์ออกจากหน้าสอบมาก) */
const HEARTBEAT_SECONDS = 60;

function formatRemaining(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
}

/** หน้าทำข้อสอบแบบทีละข้อ + แผนที่ข้อสอบ ใช้ทั้งสอบจริง (จับเวลา) และฝึกซ้อม */
export function ExamSessionScreen({ attempt }: { attempt: Attempt }) {
  const isExam = attempt.mode === "EXAM";
  const t = useTranslations("exam");
  const tCommon = useTranslations("common");
  const displayTitle = formatAttemptTitle(tCommon, attempt.exam);
  // ตัวอักษรตัวเลือก: ไทย ก ข ค ง / อังกฤษ A B C D
  const choiceLabels = t("choiceLabels").split(",");
  const router = useRouter();
  const params = useParams<{ lang?: string }>();
  const lang = params.lang ?? "th";
  const questions = attempt.exam.questions;
  const [answers, setAnswers] = useState<Record<number, number>>(() => getAnswersByQuestion(attempt.answers));
  // เริ่มที่ข้อแรกที่ยังไม่ได้ตอบ (กรณีกลับมาทำต่อ)
  const [currentIndex, setCurrentIndex] = useState(() => {
    const saved = getAnswersByQuestion(attempt.answers);
    const firstUnanswered = questions.findIndex((item) => saved[item.question.id] === undefined);
    return firstUnanswered === -1 ? 0 : firstUnanswered;
  });
  const [savingQuestion, setSavingQuestion] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [cancelConfirmationOpen, setCancelConfirmationOpen] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const [quitError, setQuitError] = useState<string | null>(null);
  // สอบจริง: นับถอยหลังจากเวลาเริ่มบนเซิร์ฟเวอร์ (รีเฟรชแล้วไม่รีเซ็ต) และส่งอัตโนมัติเมื่อหมดเวลา
  const { remainingSeconds, isExpired } = useExamTimer(isExam ? attempt.startedAt : undefined, attempt.exam.duration, () => {
    if (!attempt.completedAt) void submitExam();
  });
  const timeUp = isExam && isExpired;
  const resultUrl = `/${lang}/exam/${attempt.id}/result`;

  // ส่งไปแล้ว (เช่นกดย้อนกลับมา หรือถูกส่งอัตโนมัติระหว่างออกไป) ให้ไปหน้าผลสอบ
  useEffect(() => {
    if (attempt.completedAt) router.replace(resultUrl);
  }, [attempt.completedAt, resultUrl, router]);

  // สอบจริง: แจ้งเซิร์ฟเวอร์เป็นระยะว่ายังอยู่ในหน้าสอบ ถ้าออกไปนานเกินกำหนดเซิร์ฟเวอร์จะส่งข้อสอบให้
  useEffect(() => {
    if (!isExam || attempt.completedAt) return;

    async function beat() {
      try {
        const status = await sendHeartbeat(attempt.id);
        if (status.completed) {
          window.localStorage.removeItem("pausedExam");
          router.replace(resultUrl);
        }
      } catch (error) {
        console.error(error);
      }
    }

    function handleVisibility() {
      // กลับมาที่หน้าสอบ: ตรวจทันที / กำลังออก: บันทึกเวลาที่ออกไว้ (keepalive ส่งได้แม้ปิดแท็บ)
      if (document.visibilityState === "visible") void beat();
      else void sendHeartbeat(attempt.id, { keepalive: true }).catch(() => undefined);
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") void beat();
    }, HEARTBEAT_SECONDS * 1000);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handleVisibility);
    };
  }, [isExam, attempt.completedAt, attempt.id, resultUrl, router]);

  async function answerQuestion(questionId: number, choiceId: number) {
    if (timeUp) return;
    setAnswers((current) => ({ ...current, [questionId]: choiceId }));
    setSavingQuestion(questionId);
    try {
      const result = await saveAnswer(attempt.id, questionId, choiceId);
      if (result.autoSubmitted) router.replace(resultUrl);
    } finally {
      setSavingQuestion(null);
    }
  }

  // ฝึกซ้อม: หยุดพักไว้ (กลับมาทำต่อได้) หรือทิ้ง / สอบจริง: ออกกลางคัน = ทิ้ง ไม่บันทึกประวัติ
  function pauseExam() {
    window.localStorage.setItem("pausedExam", JSON.stringify({ attemptId: attempt.id, title: displayTitle }));
    router.push(`/${lang}`);
  }

  // ทิ้งรอบนี้: สอบจริง = ออกกลางคัน / ฝึกซ้อม = ไม่ต้องการบันทึก (ลบทิ้ง ไม่ขึ้นในประวัติ)
  async function discardAttempt() {
    if (quitting) return;
    setQuitting(true);
    setQuitError(null);
    try {
      await discardExamAttempt(attempt.id);
      window.localStorage.removeItem("pausedExam");
      router.replace(`/${lang}`);
    } catch (error) {
      console.error(error);
      setQuitError(t("discardFailed"));
      setQuitting(false);
    }
  }

  async function submitExam() {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await fetch(`/api/attempts/${attempt.id}/submit`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(payload?.message ?? "submit failed");
      }
      window.localStorage.removeItem("pausedExam");
      router.push(resultUrl);
    } catch (error) {
      console.error(error);
      setSubmitError(t("submitFailed"));
      setSubmitting(false);
    }
  }

  function goToQuestion(index: number) {
    setCurrentIndex(Math.min(Math.max(index, 0), questions.length - 1));
    window.scrollTo({ top: 0 });
  }

  const lowTime = isExam && remainingSeconds !== null && remainingSeconds <= 300;
  const answeredCount = Object.keys(answers).length;
  const currentQuestion = questions[currentIndex];
  // ตอบข้อปัจจุบันแล้ว: ปุ่ม "ถัดไป" เปลี่ยนเป็นสีหลักเพื่อชวนไปข้อต่อไป
  const currentAnswered = currentQuestion !== undefined && answers[currentQuestion.question.id] !== undefined;
  const isLastQuestion = currentIndex === questions.length - 1;
  // ปุ่ม "ถัดไป" กลายเป็น "ส่งข้อสอบ" เมื่อตอบครบทุกข้อ หรืออยู่ข้อสุดท้ายและตอบไปแล้วอย่างน้อย 1 ข้อ
  // (ยังไม่ตอบเลยจะไม่ขึ้น กันกดส่งพลาด ยังส่งได้จากปุ่มด้านบน)
  const showSubmitInsteadOfNext = answeredCount === questions.length || (isLastQuestion && answeredCount > 0);
  // ข้อสุดท้ายแต่ยังไม่ได้ตอบสักข้อ: พาไปข้อแรกที่ยังไม่ได้ตอบ
  const firstUnansweredIndex = questions.findIndex((item) => answers[item.question.id] === undefined);

  // กลุ่มข้อตามหมวด (ข้อติดกันที่เป็นวิชาเดียวกัน) สำหรับแผนที่ข้อสอบ
  const contiguousGroups = questions.reduce<{ subjectId: number; name: string; items: { examQuestion: ExamQuestion; index: number }[] }[]>((groups, examQuestion, index) => {
    const last = groups[groups.length - 1];
    if (last && last.subjectId === examQuestion.question.subject.id) last.items.push({ examQuestion, index });
    else groups.push({ subjectId: examQuestion.question.subject.id, name: examQuestion.question.subject.name, items: [{ examQuestion, index }] });
    return groups;
  }, []);
  // แยกหัวข้อหมวดเมื่อเป็นสอบจริง หรือฝึกซ้อมตั้งแต่ MIN_QUESTIONS_FOR_SECTIONS ข้อขึ้นไป
  // และข้อของแต่ละวิชาต้องอยู่ติดกัน (ถ้าสุ่มลำดับปนกันจะแสดงเป็นตารางเดียว)
  const groupedBySubject = (isExam || questions.length >= MIN_QUESTIONS_FOR_SECTIONS)
    && new Set(contiguousGroups.map((group) => group.subjectId)).size === contiguousGroups.length;
  const subjectGroups = groupedBySubject
    ? contiguousGroups
    : [{ subjectId: 0, name: "", items: questions.map((examQuestion, index) => ({ examQuestion, index })) }];

  function renderQuestion(examQuestion: ExamQuestion, position: number) {
    const question = examQuestion.question;
    const answered = answers[question.id] !== undefined;
    return <article className="space-y-4"><div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3"><div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--muted)]"><span>{t("questionOf", { current: position, total: questions.length })}</span><span className="rounded-md bg-[var(--primary)] px-2 py-1 text-[11px] text-white sm:px-3 sm:text-[12px]">{question.subject.name}</span>{answered ? <span className="rounded-md bg-[rgba(143,227,77,0.16)] px-2 py-1 text-[11px] font-bold text-[var(--success)] sm:text-[12px]">✓ {t("answeredStatus")}</span> : null}</div><div className="flex flex-wrap gap-1 sm:gap-2"><button type="button" className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--muted)] font-medium sm:px-3 sm:py-2 sm:text-[12px]">☆ {t("flag")}</button><button type="button" className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--muted)] font-medium sm:px-3 sm:py-2 sm:text-[12px]">♥ {t("favorite")}</button><button type="button" className="rounded-lg border border-[rgba(242,100,118,0.4)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--danger)] sm:px-3 sm:py-2 sm:text-[12px]">⚑ {t("report")}</button></div></div><h2 className="text-base font-bold leading-7 md:text-lg">{question.question}</h2><div className="space-y-3">{question.choices.map((choice, choiceIndex) => { const selected = answers[question.id] === choice.id; return <button type="button" key={choice.id} onClick={() => void answerQuestion(question.id, choice.id)} disabled={timeUp} aria-pressed={selected} className={`flex w-full items-center gap-3 rounded-xl border px-4 py-4 text-left text-sm transition ${selected ? "border-[var(--primary)] bg-[var(--choice-selected)]" : "border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--primary-bright)]"}`}><span className={`grid size-4 shrink-0 place-items-center rounded-full border-2 ${selected ? "border-[var(--primary)] bg-[var(--primary)]" : "border-[var(--muted)]"}`}><span className={`size-2 rounded-full ${selected ? "bg-white" : "hidden"}`} /></span><strong className={`w-5 shrink-0 ${selected ? "text-[var(--primary-bright)]" : "text-[var(--muted)] font-medium"}`}>{choiceLabels[choiceIndex] ?? choiceIndex + 1}</strong><span>{choice.text}</span>{savingQuestion === question.id && selected ? <span className="ml-auto text-[12px] text-[var(--muted)] font-medium">{t("saving")}</span> : null}</button>; })}</div></article>;
  }

  return (
    <div className="min-h-screen bg-[var(--background)] pb-10 text-[var(--foreground)]">
      <header className="sticky top-0 z-20 border-b border-[var(--exam-bar-border)] bg-[var(--exam-bar)] shadow-[0_4px_18px_rgba(0,0,0,0.28)]">
        {isExam ? <p role="note" className="border-b border-[rgba(245,170,58,0.35)] bg-[var(--warning-soft)] px-4 py-1.5 text-center text-[13px] font-semibold text-[var(--warning-strong)]">⏱️ {t("awayWarning", { minutes: attempt.awayLimitMinutes })}</p> : null}
        <div className="mx-auto flex max-w-[1010px] items-center justify-between gap-3 px-4 py-3 md:px-8">
          <div className="min-w-0"><h1 className="truncate text-sm font-bold md:text-base">🏆 {displayTitle}</h1><p className="mt-1 truncate text-[12px] text-[var(--muted-strong)]">{isExam ? t("examSummary", { count: questions.length, minutes: attempt.exam.duration ?? 0 }) : t("practiceSummary", { count: questions.length })}</p></div>
          <div className="flex shrink-0 items-center gap-2">{isExam ? <span role="timer" aria-label={t("timeRemaining")} className={`rounded-lg px-3 py-2 font-mono text-xs font-bold tabular-nums ${lowTime ? "bg-[rgba(242,100,118,0.2)] text-[var(--danger)]" : "bg-[var(--chip-blue)] text-[var(--muted-strong)]"}`}>⏱ {remainingSeconds === null ? "--:--:--" : formatRemaining(remainingSeconds)}</span> : <span className="hidden rounded-lg bg-[var(--warning-soft)] px-3 py-2 text-[12px] font-bold text-[var(--warning-strong)] sm:block">⚡ {t("noTimer")}</span>}<button type="button" onClick={() => setCancelConfirmationOpen(true)} className="rounded-lg border border-[var(--border)] px-3 py-2 text-[12px] font-semibold text-[var(--muted-strong)]">× {t("cancel")}</button><button type="button" onClick={() => setSubmitted(true)} className="rounded-lg bg-[var(--warning)] px-3 py-2 text-[12px] font-bold text-[#241a0a]">{t("submitExam")}</button></div>
        </div>
      </header>
      <main className="mx-auto max-w-[1010px] space-y-5 px-4 py-6 md:px-8 md:py-8">
        <div className="flex items-center justify-between gap-3 text-xs font-semibold text-[var(--muted)]"><span>{isExam ? `⏱️ ${t("examModeLabel")}` : `🎯 ${t("practiceModeLabel")}`}</span><span>{t("positionSummary", { current: currentIndex + 1, total: questions.length, answered: answeredCount })}</span></div>
        {currentQuestion ? <section className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 md:p-6">
          {renderQuestion(currentQuestion, currentIndex + 1)}
          <div className="mt-6 flex items-center justify-between gap-3"><button type="button" onClick={() => goToQuestion(currentIndex - 1)} disabled={currentIndex === 0} className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-xs font-semibold transition hover:border-[var(--primary-bright)] disabled:cursor-not-allowed disabled:opacity-40">← {t("previous")}</button>{showSubmitInsteadOfNext ? <button type="button" onClick={() => setSubmitted(true)} className="rounded-xl bg-[var(--warning)] px-4 py-2.5 text-xs font-bold text-[#241a0a]">{t("submitExam")}</button> : isLastQuestion ? <button type="button" onClick={() => goToQuestion(firstUnansweredIndex)} className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-xs font-semibold transition hover:border-[var(--primary-bright)]">{t("goToUnanswered", { number: firstUnansweredIndex + 1 })} →</button> : <button type="button" onClick={() => goToQuestion(currentIndex + 1)} className={`rounded-xl border px-4 py-2.5 text-xs font-semibold transition ${currentAnswered ? "border-transparent! bg-[var(--primary)] text-white hover:bg-[var(--primary-bright)]" : "border-[var(--border)] hover:border-[var(--primary-bright)]"}`}>{t("next")} →</button>}</div>
        </section> : null}
        <nav aria-label={t("questionMap")} className="space-y-4 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-4 md:p-5">
          {subjectGroups.map((group) => <div key={`${group.subjectId}-${group.items[0].index}`}>{subjectGroups.length > 1 ? <p className="mb-2 text-[13px] font-semibold text-[var(--muted)]">{t("subjectSection", { subject: group.name, count: group.items.length })}</p> : null}<div className="grid grid-cols-5 gap-2 sm:grid-cols-10">{group.items.map(({ examQuestion, index }) => { const answered = answers[examQuestion.question.id] !== undefined; const active = index === currentIndex; return <button type="button" key={examQuestion.question.id} onClick={() => goToQuestion(index)} aria-current={active ? "step" : undefined} aria-label={`${t("question", { current: index + 1, total: questions.length })}${answered ? ` - ${t("answeredStatus")}` : ""}`} className={`grid aspect-square place-items-center rounded-xl border text-xs font-bold transition ${active ? "border-2 border-[#4c8dff]! bg-[var(--map-current)] text-[var(--foreground)]" : answered ? "border-[rgba(143,227,77,0.5)]! bg-[rgba(143,227,77,0.14)] text-[var(--success)]" : "border-transparent bg-[var(--surface-soft)] text-[var(--muted)] font-medium hover:border-[var(--primary-bright)]"}`}>{index + 1}</button>; })}</div></div>)}
        </nav>
      </main>
      {timeUp ? <div role="alertdialog" aria-modal="true" className="fixed inset-0 z-40 grid place-items-center bg-black/80 p-4 backdrop-blur-[5px]"><div className="w-full max-w-[400px] rounded-[18px] border border-[var(--border)] bg-[var(--surface-raised)] p-6 text-center"><p className="text-3xl">⏰</p><h2 className="mt-2 text-base font-bold">{t("timeUpTitle")}</h2><p className="mt-2 text-xs text-[var(--muted)] font-medium">{submitError ?? t("timeUpDescription")}</p>{submitError ? <button type="button" onClick={() => void submitExam()} disabled={submitting} className="mt-4 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white disabled:opacity-60">{t("confirmSubmit")}</button> : null}</div></div> : null}
      {submitted ? <div className="fixed inset-0 z-30 grid place-items-center bg-black/75 p-4 backdrop-blur-[5px]"><div role="dialog" aria-modal="true" className="w-full max-w-[440px] rounded-[18px] border border-[var(--border)] bg-[var(--surface-raised)] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.5)]"><h2 className="text-base font-bold">{t("submitConfirm")}</h2><p className="mt-3 text-xs font-semibold">{t("answeredSummary", { answered: answeredCount, total: questions.length })}</p>{questions.length - answeredCount > 0 ? <p className="mt-2 text-xs font-semibold text-[var(--warning)]">{t("unansweredSummary", { count: questions.length - answeredCount })}</p> : null}{submitError ? <p role="alert" className="mt-3 rounded-lg bg-[rgba(242,100,118,0.12)] px-3 py-2 text-xs font-semibold text-[var(--danger)]">{submitError}</p> : null}<div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setSubmitted(false)} disabled={submitting} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold">{t("backToExam")}</button><button type="button" onClick={() => void submitExam()} disabled={submitting} className="rounded-lg bg-[var(--primary)] px-3 py-2 text-xs font-bold text-white disabled:opacity-60">{submitting ? t("submittingExam") : t("confirmSubmit")}</button></div></div></div> : null}
      {cancelConfirmationOpen ? <div className="fixed inset-0 z-30 grid place-items-center bg-black/75 p-4 backdrop-blur-[5px]"><div role="dialog" aria-modal="true" className="w-full max-w-[440px] rounded-[18px] border border-[var(--border)] bg-[var(--surface-raised)] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.5)]"><h2 className="text-base font-bold">{isExam ? t("quitExamTitle") : t("leaveExamTitle")}</h2><p className="mt-3 text-xs leading-5 text-[var(--muted)] font-medium">{isExam ? t("quitExamDescription", { minutes: attempt.awayLimitMinutes }) : t("leaveExamDescriptionPractice")}</p>{quitError ? <p role="alert" className="mt-3 rounded-lg bg-[rgba(242,100,118,0.12)] px-3 py-2 text-xs font-semibold text-[var(--danger)]">{quitError}</p> : null}<div className="mt-6 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => setCancelConfirmationOpen(false)} disabled={quitting} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold">{t("continueExam")}</button>{isExam ? <button type="button" onClick={() => void discardAttempt()} disabled={quitting} className="rounded-lg bg-[var(--danger)] px-3 py-2 text-xs font-bold text-white disabled:opacity-60">{quitting ? t("quittingExam") : t("quitExam")}</button> : <><button type="button" onClick={() => void discardAttempt()} disabled={quitting} className="rounded-lg border border-[rgba(242,100,118,0.55)] px-3 py-2 text-xs font-bold text-[var(--danger)] transition hover:bg-[rgba(242,100,118,0.12)] disabled:opacity-60">{quitting ? t("discarding") : t("discardPractice")}</button><button type="button" onClick={pauseExam} disabled={quitting} className="rounded-lg bg-[var(--danger)] px-3 py-2 text-xs font-bold text-white disabled:opacity-60">{t("leaveExam")}</button></>}</div></div></div> : null}
    </div>
  );
}
