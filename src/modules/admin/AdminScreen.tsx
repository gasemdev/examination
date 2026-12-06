"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { DashboardHeader } from "@/modules/dashboard/components/DashboardHeader";
import { formatAttemptTitle, type AttemptTitleFields } from "@/modules/exam/utils/attempt-title";
import { AdminActivity } from "@/modules/admin/AdminActivity";
import { AdminCatalog } from "@/modules/admin/AdminCatalog";
import { AdminQuestions } from "@/modules/admin/AdminQuestions";
import { AdminUsers } from "@/modules/admin/AdminUsers";
import { Chip, DailyBars, formatDate, TableState, useAdminData } from "@/modules/admin/admin-ui";

const TABS = ["overview", "questions", "exams", "users", "activity", "admins"] as const;
type Tab = (typeof TABS)[number];

/** หน้าแอดมิน: แท็บเก็บไว้ใน hash (#questions) เพื่อให้กดรีเฟรช/แชร์ลิงก์แล้วกลับมาแท็บเดิม */
export function AdminScreen() {
  const t = useTranslations("admin");
  const [tab, setTab] = useState<Tab>("overview");

  useEffect(() => {
    function readHash() {
      const hash = window.location.hash.slice(1) as Tab;
      setTab(TABS.includes(hash) ? hash : "overview");
    }
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);

  function openTab(next: Tab) {
    setTab(next);
    window.history.replaceState(null, "", next === "overview" ? window.location.pathname : `#${next}`);
  }

  return (
    <div className="app-shell text-[var(--foreground)]">
      <DashboardHeader />
      <main className="mx-auto w-full max-w-[1225px] space-y-6 px-5 py-8 md:px-8 md:py-12">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">🛠️ {t("title")}</h1>
          <p className="mt-2 text-sm text-[var(--muted)] font-medium">{t("description")}</p>
        </div>
        {/* แถบแท็บติดใต้ header ตอนเลื่อนหน้า เปลี่ยนแท็บได้โดยไม่ต้องเลื่อนกลับขึ้นไป */}
        <nav className="sticky-tabs sticky top-(--app-header-h,72px) z-30 flex gap-2 overflow-x-auto border-b border-[var(--border)]" role="tablist">
          {TABS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              onClick={() => openTab(item)}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition ${tab === item ? "border-[var(--primary-bright)] text-[var(--foreground)]" : "border-transparent text-[var(--muted)] font-medium hover:text-[var(--foreground)]"}`}
            >
              {t(`tab.${item}`)}
            </button>
          ))}
        </nav>
        {tab === "overview" ? <AdminOverview /> : tab === "questions" ? <AdminQuestions /> : tab === "exams" ? <AdminCatalog /> : tab === "activity" ? <AdminActivity /> : <AdminUsers role={tab === "admins" ? "ADMIN" : "STUDENT"} key={tab} />}
      </main>
    </div>
  );
}

type RankedStudent = { id: number; name: string; averageScore: number; attempts: number };

type Stats = {
  passPercent: number;
  students: number;
  pendingStudents: number;
  activeStudents: number;
  questions: number;
  activeQuestions: number;
  exams: number;
  subjects: number;
  attempts: number;
  averageScore: number;
  passRate: number;
  daily: { date: string; count: number }[];
  subjectAccuracy: { name: string; answered: number; accuracy: number }[];
  hardestQuestions: { id: number; question: string; subject: string; answered: number; wrong: number }[];
  topStudents: RankedStudent[];
  bottomStudents: RankedStudent[];
  recentAttempts: (AttemptTitleFields & { id: number; user: string; mode: "EXAM" | "PRACTICE"; score: number; completedAt: string })[];
};

function AdminOverview() {
  const t = useTranslations("admin");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { data, error } = useAdminData<Stats>("stats");

  if (!data) return <div className="app-panel"><TableState error={!!error}>{error ?? t("loading")}</TableState></div>;

  const metrics = [
    { label: t("stats.students"), value: data.students, note: t("stats.activeStudents", { count: data.activeStudents }) },
    { label: t("stats.questions"), value: data.questions, note: t("stats.active", { count: data.activeQuestions }) },
    { label: t("stats.exams"), value: data.exams, note: t("stats.subjects", { count: data.subjects }) },
    { label: t("stats.attempts"), value: data.attempts, note: t("stats.average", { score: data.averageScore }) },
    { label: t("stats.passRate"), value: `${data.passRate}%`, note: t("stats.passLine", { percent: data.passPercent }) },
  ];

  return (
    <div className="space-y-6">
      {/* มีนักเรียนสมัครเองรออนุมัติ: ลิงก์ไปแท็บนักเรียน (hashchange จะสลับแท็บให้) */}
      {data.pendingStudents > 0 ? (
        <a href="#users" className="flex items-center justify-between gap-3 rounded-xl border border-[var(--warning-tile-border)] bg-[var(--warning-tile)] px-5 py-3 text-sm font-semibold text-[var(--warning-tile-text)] transition hover:border-[var(--warning)]">
          <span>⏳ {t("overview_pending", { count: data.pendingStudents })}</span><span aria-hidden="true">→</span>
        </a>
      ) : null}
      <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
        {metrics.map((metric) => (
          <div key={metric.label} className="app-panel p-5">
            <p className="text-xs text-[var(--muted)] font-medium">{metric.label}</p>
            <p className="mt-2 text-3xl font-bold">{metric.value}</p>
            <p className="mt-1 text-xs text-[var(--muted)] font-medium">{metric.note}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="app-panel p-6">
          <h2 className="font-bold">{t("stats.dailyTitle")}</h2>
          <div className="mt-6"><DailyBars days={data.daily} /></div>
        </section>

        <section className="app-panel p-6">
          <h2 className="font-bold">{t("stats.subjectTitle")}</h2>
          {data.subjectAccuracy.length === 0 ? <TableState>{t("stats.noData")}</TableState> : (
            <ul className="mt-4 space-y-3">
              {data.subjectAccuracy.map((subject) => (
                <li key={subject.name}>
                  <div className="flex justify-between text-sm"><span className="truncate">{subject.name}</span><span className="font-semibold">{subject.accuracy}% <span className="text-xs font-medium text-[var(--muted)]">({subject.answered})</span></span></div>
                  <div className="mt-1 h-2 rounded-full bg-[var(--surface-soft)]"><div className={`h-full rounded-full ${subject.accuracy >= data.passPercent ? "bg-[var(--success)]" : "bg-[var(--danger)]"}`} style={{ width: `${subject.accuracy}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <StudentRanking title={t("stats.topStudents")} students={data.topStudents} passPercent={data.passPercent} startRank={1} />
        <StudentRanking title={t("stats.bottomStudents")} students={data.bottomStudents} passPercent={data.passPercent} startRank={null} />

        <section className="app-panel p-6">
          <h2 className="font-bold">{t("stats.hardestTitle")}</h2>
          {data.hardestQuestions.length === 0 ? <TableState>{t("stats.noData")}</TableState> : (
            <ul className="mt-4 divide-y divide-[var(--border)]">
              {data.hardestQuestions.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <div className="min-w-0"><p className="line-clamp-2">#{item.id} {item.question}</p><p className="mt-1 text-xs text-[var(--muted)] font-medium">{item.subject}</p></div>
                  <span className="whitespace-nowrap font-semibold text-[var(--danger)]">{t("stats.wrongRate", { percent: Math.round((item.wrong / item.answered) * 100), count: item.answered })}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="app-panel p-6">
          <h2 className="font-bold">{t("stats.recentTitle")}</h2>
          {data.recentAttempts.length === 0 ? <TableState>{t("stats.noData")}</TableState> : (
            <ul className="mt-4 divide-y divide-[var(--border)]">
              {data.recentAttempts.map((attempt) => (
                <li key={attempt.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <div className="min-w-0"><p className="truncate font-semibold">{attempt.user}</p><p className="truncate text-xs text-[var(--muted)] font-medium">{formatAttemptTitle(tCommon, attempt)} · {formatDate(attempt.completedAt, locale)}</p></div>
                  <div className="flex items-center gap-2"><Chip tone={attempt.mode === "EXAM" ? "primary" : "warning"}>{t(`mode.${attempt.mode}`)}</Chip><span className={`font-bold ${attempt.score >= data.passPercent ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{Math.round(attempt.score)}%</span></div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/** การ์ดอันดับนักเรียน (คะแนนเฉลี่ยจากทุกรอบที่ส่ง) startRank = null ไม่แสดงลำดับ */
function StudentRanking({ title, students, passPercent, startRank }: { title: string; students: RankedStudent[]; passPercent: number; startRank: number | null }) {
  const t = useTranslations("admin");
  return (
    <section className="app-panel p-6">
      <h2 className="font-bold">{title}</h2>
      <p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("stats.rankingNote")}</p>
      {students.length === 0 ? <TableState>{t("stats.noData")}</TableState> : (
        <ol className="mt-4 divide-y divide-[var(--border)]">
          {students.map((student, index) => (
            <li key={student.id} className="flex items-center gap-3 py-3 text-sm">
              {startRank !== null ? <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--surface-soft)] text-xs font-bold">{startRank + index}</span> : null}
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{student.name}</p><p className="text-xs text-[var(--muted)] font-medium">{t("stats.rankingAttempts", { count: student.attempts })}</p></div>
              <span className={`font-bold ${student.averageScore >= passPercent ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{student.averageScore}%</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
