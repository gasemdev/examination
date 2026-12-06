"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { ListPagination, usePageState } from "@/components/ui/Pagination";
import { pageOf, type Paged } from "@/lib/pagination";
import { EXAM_SCHEDULE_TRACKS, type ExamSchedule, type ExamScheduleTrack } from "@/config/exam-schedule";
import { DatePicker } from "@/components/ui/DatePicker";
import { useToast } from "@/components/ui/Toast";
import { AdminLeaderboard } from "@/modules/admin/AdminLeaderboard";
import { GamificationSettings } from "@/modules/admin/AdminGamification";
import { formatAttemptTitle, type AttemptTitleFields } from "@/modules/exam/utils/attempt-title";
import {
  AdminModal, Chip, DailyBars, formatDate, formatDateTime, ghostButton, inputClass, primaryButton, sendAdmin, TableState, useAdminData, useValidator,
} from "@/modules/admin/admin-ui";

type Mode = "EXAM" | "PRACTICE";
type SubmitReason = "MANUAL" | "TIME_UP" | "AWAY";
type AttemptRow = AttemptTitleFields & {
  id: number; user: { id: number; name: string }; mode: Mode; score: number | null; questionCount: number; answered: number; correct: number;
  startedAt: string; completedAt: string | null; submitReason: SubmitReason | null;
};
type AttemptPage = Paged<AttemptRow> & { passPercent: number };
type StudentOption = { id: number; name: string | null; email: string };

const KINDS = ["set", "random", "subject", "daily"] as const;
const emptyFilters = { userId: "", kind: "", mode: "", status: "", from: "", to: "" };

/**
 * แท็บกิจกรรม: อันดับ/สถิติ/ภารกิจของนักเรียน + ตั้งค่าแต้ม ภารกิจ ยศ เป้าหมายประจำสัปดาห์ และวันสอบ
 * (รายการรอบสอบรายคนดูได้จากแท็บนักเรียน → ดูกิจกรรม)
 */
export function AdminActivity() {
  // บันทึกค่าแต้มแล้วโหลดตารางอันดับใหม่ให้เห็นผลทันที
  const [version, setVersion] = useState(0);
  return (
    <div className="space-y-6">
      <AdminLeaderboard key={version} />
      <GamificationSettings onSaved={() => setVersion((value) => value + 1)} />
      <WeeklyGoalSetting />
      <ExamScheduleSetting />
    </div>
  );
}

function WeeklyGoalSetting() {
  const t = useTranslations("admin.activity");
  const tAdmin = useTranslations("admin");
  const toast = useToast();
  const check = useValidator();
  const { data } = useAdminData<{ weeklyGoal: number }>("settings");
  const [goal, setGoal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const value = goal ?? (data ? String(data.weeklyGoal) : "");

  async function save() {
    const problem = check.first(check.required(value, t("goalField")), check.positiveInt(value, t("goalField")));
    if (problem) return toast.error(problem);
    setSaving(true);
    try {
      await sendAdmin("PATCH", "settings", { weeklyGoal: Number(value) });
      toast.success(t("goalSaved"));
      setGoal(null);
    } catch (reason) {
      toast.error((reason as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="app-panel flex flex-col gap-4 p-6 md:flex-row md:items-center">
      <div className="min-w-0 flex-1">
        <h2 className="font-bold">{t("goalTitle")}</h2>
        <p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("goalHint")}</p>
      </div>
      <div className="flex items-center gap-3">
        <div className="w-24 shrink-0"><input type="number" min={1} max={100} aria-label={t("goalField")} className={`${inputClass} text-center`} value={value} disabled={!data} onChange={(event) => setGoal(event.target.value)} /></div>
        <span className="whitespace-nowrap text-sm text-[var(--muted)] font-medium">{t("goalUnit")}</span>
        <button type="button" className={primaryButton} disabled={!data || saving || goal === null} onClick={() => void save()}>{saving ? tAdmin("saving") : tAdmin("save")}</button>
      </div>
    </section>
  );
}

const TRACK_LABEL: Record<ExamScheduleTrack, "administrationSets" | "evidenceSets" | "operationsSets"> = {
  ADMINISTRATION: "administrationSets",
  FORENSIC: "evidenceSets",
  OPERATIONS: "operationsSets",
};

/** ISO (เวลาใดก็ได้) → ค่า input datetime-local ตามเวลาไทย "YYYY-MM-DDTHH:mm" */
const toThaiInput = (iso: string) => new Date(new Date(iso).getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 16);
/** ค่า input datetime-local (เวลาไทย) → ISO พร้อมเขตเวลา +07:00 */
const fromThaiInput = (value: string) => `${value}:00+07:00`;

/** วันสอบจริงของแต่ละสาย: ใช้กับตัวนับถอยหลังในหน้าแรกและแดชบอร์ดนักเรียน (เวลาประเทศไทย) */
function ExamScheduleSetting() {
  const t = useTranslations("admin.activity");
  const tAdmin = useTranslations("admin");
  const tDashboard = useTranslations("dashboard");
  const toast = useToast();
  const { data, reload } = useAdminData<{ examSchedule: ExamSchedule }>("settings");
  const [edits, setEdits] = useState<Partial<Record<ExamScheduleTrack, string>>>({});
  const [saving, setSaving] = useState(false);
  const valueOf = (track: ExamScheduleTrack) => edits[track] ?? (data ? toThaiInput(data.examSchedule[track]) : "");
  const changed = Object.keys(edits).length > 0;

  async function save() {
    if (EXAM_SCHEDULE_TRACKS.some((track) => !valueOf(track))) return toast.error(t("scheduleRequired"));
    setSaving(true);
    try {
      const examSchedule = Object.fromEntries(Object.entries(edits).map(([track, value]) => [track, fromThaiInput(value!)]));
      await sendAdmin("PATCH", "settings", { examSchedule });
      toast.success(t("scheduleSaved"));
      setEdits({});
      reload();
    } catch (reason) {
      toast.error((reason as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="app-panel space-y-4 p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">{t("scheduleTitle")}</h2>
          <p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("scheduleHint")}</p>
        </div>
        <button type="button" className={`${primaryButton} self-start`} disabled={!data || saving || !changed} onClick={() => void save()}>{saving ? tAdmin("saving") : tAdmin("save")}</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {EXAM_SCHEDULE_TRACKS.map((track) => (
          <div key={track} className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--muted)]">{tDashboard(TRACK_LABEL[track])}</span>
            <DatePicker withTime aria-label={tDashboard(TRACK_LABEL[track])} value={valueOf(track)} disabled={!data} onChange={(value) => setEdits((current) => ({ ...current, [track]: value }))} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** รายการรอบของนักเรียน (ล่าสุดก่อน) ใส่ userId = ดูเฉพาะคนเดียว (ไม่แสดงตัวกรองนักเรียน) */
export function AttemptList({ userId }: { userId?: number }) {
  const t = useTranslations("admin");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [filters, setFilters] = useState(emptyFilters);
  const [viewing, setViewing] = useState<number | null>(null);
  // ตัวกรองนักเรียน: โหลดรายชื่อเฉพาะตอนดูรวมทุกคน
  const students = useAdminData<StudentOption[]>(userId ? null : "users").data ?? [];
  // เปลี่ยนตัวกรองแล้วกลับไปหน้า 1
  const { page, goToPage, listRef } = usePageState(JSON.stringify(filters));

  const params = { ...filters, userId: userId ? String(userId) : filters.userId };
  const query = new URLSearchParams([...Object.entries(params).filter(([, value]) => value !== ""), ["page", String(page)]]);
  const { data, error } = useAdminData<AttemptPage>(`attempts?${query}`);
  const setFilter = (key: keyof typeof emptyFilters, value: string) => setFilters((current) => ({ ...current, [key]: value }));
  const filtered = Object.entries(emptyFilters).some(([key]) => filters[key as keyof typeof emptyFilters] !== "");

  return (
    <div className="space-y-4">
      <div className={`grid gap-3 sm:grid-cols-2 ${userId ? "lg:grid-cols-5" : "lg:grid-cols-6"}`}>
        {userId ? null : (
          <select className={inputClass} aria-label={t("activity.allStudents")} value={filters.userId} onChange={(event) => setFilter("userId", event.target.value)}>
            <option value="">{t("activity.allStudents")}</option>
            {students.map((student) => <option key={student.id} value={student.id}>{student.name ?? student.email}</option>)}
          </select>
        )}
        <select className={inputClass} aria-label={t("activity.allKinds")} value={filters.kind} onChange={(event) => setFilter("kind", event.target.value)}>
          <option value="">{t("activity.allKinds")}</option>
          {KINDS.map((kind) => <option key={kind} value={kind}>{t(`activity.kind.${kind}`)}</option>)}
        </select>
        <select className={inputClass} aria-label={t("activity.allModes")} value={filters.mode} onChange={(event) => setFilter("mode", event.target.value)}>
          <option value="">{t("activity.allModes")}</option>
          <option value="EXAM">{t("mode.EXAM")}</option>
          <option value="PRACTICE">{t("mode.PRACTICE")}</option>
        </select>
        <select className={inputClass} aria-label={t("activity.allStatus")} value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
          <option value="">{t("activity.allStatus")}</option>
          <option value="completed">{t("activity.completed")}</option>
          <option value="inProgress">{t("activity.inProgress")}</option>
        </select>
        <DatePicker aria-label={t("activity.from")} title={t("activity.from")} placeholder={t("activity.from")} value={filters.from} max={filters.to || undefined} onChange={(value) => setFilter("from", value)} />
        <DatePicker aria-label={t("activity.to")} title={t("activity.to")} placeholder={t("activity.to")} value={filters.to} min={filters.from || undefined} onChange={(value) => setFilter("to", value)} />
      </div>
      {filtered ? <button type="button" className={ghostButton} onClick={() => setFilters(emptyFilters)}>{t("activity.clear")}</button> : null}

      {data ? <p className="text-sm text-[var(--muted)] font-medium">{t("activity.total", { count: data.total })}</p> : null}
      <div ref={listRef} className="app-panel scroll-mt-4 overflow-hidden">
        {!data ? <TableState error={!!error}>{error ?? t("loading")}</TableState> : data.items.length === 0 ? <TableState>{t("activity.empty")}</TableState> : (
          <ul className="divide-y divide-[var(--border)]">
            {data.items.map((attempt) => (
              <li key={attempt.id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{userId ? formatAttemptTitle(tCommon, attempt) : attempt.user.name}</p>
                  {userId ? null : <p className="truncate text-xs text-[var(--muted)] font-medium">{formatAttemptTitle(tCommon, attempt)}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Chip tone={attempt.mode === "EXAM" ? "primary" : "warning"}>{t(`mode.${attempt.mode}`)}</Chip>
                    {attempt.completedAt ? <Chip tone="success">{t("activity.completed")}</Chip> : <Chip>{t("activity.inProgress")}</Chip>}
                    {attempt.submitReason && attempt.submitReason !== "MANUAL" ? <Chip tone="danger">{t(`activity.reason.${attempt.submitReason}`)}</Chip> : null}
                    <span className="text-xs text-[var(--muted)] font-medium">{t("activity.progress", { answered: attempt.answered, total: attempt.questionCount, correct: attempt.correct })}</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--muted)] font-medium">
                    {t("activity.started", { date: formatDateTime(attempt.startedAt, locale) })}
                    {attempt.completedAt ? ` · ${t("activity.submitted", { date: formatDateTime(attempt.completedAt, locale) })}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {attempt.score !== null ? <span className={`text-lg font-bold ${attempt.score >= data.passPercent ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{Math.round(attempt.score)}%</span> : null}
                  <button type="button" className={ghostButton} onClick={() => setViewing(attempt.id)}>{t("activity.view")}</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {data ? <ListPagination data={data} onChange={goToPage} summary={(range) => t("activity.range", range)} /> : null}

      {viewing !== null ? <AttemptDetail id={viewing} onClose={() => setViewing(null)} /> : null}
    </div>
  );
}

type AttemptResult = {
  user: { id: number; name: string };
  passPercent: number;
  exam: AttemptTitleFields;
  result: {
    score: number | null; submitReason: SubmitReason | null; mode: Mode; totalQuestions: number; answeredQuestions: number; unansweredQuestions: number;
    correctAnswers: number; incorrectAnswers: number; startedAt: string; completedAt: string | null;
  };
  subjectStats: Record<string, { correct: number; total: number }>;
  answers: { questionId: number; question: string; explanation: string | null; subject: string; selectedChoice: { text: string } | null; correctChoice: { text: string } | null; isCorrect: boolean | null }[];
};

/** ผลและเฉลยรายข้อของรอบหนึ่ง */
function AttemptDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const t = useTranslations("admin");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { data, error } = useAdminData<AttemptResult>(`attempts/${id}`);
  const [onlyWrong, setOnlyWrong] = useState(false);

  const answers = (data?.answers ?? []).map((answer, index) => ({ ...answer, number: index + 1 })).filter((answer) => !onlyWrong || answer.isCorrect !== true);
  // เฉลยรายข้อแบ่งหน้าละ 10 ข้อ (สลับ "เฉพาะข้อผิด" แล้วกลับไปหน้า 1)
  const { page, goToPage, listRef } = usePageState(onlyWrong);
  const answerPage = pageOf(answers, page);

  return (
    <AdminModal wide title={t("activity.detailTitle")} onClose={onClose} footer={<button type="button" className={ghostButton} onClick={onClose}>{t("close")}</button>}>
      {!data ? <TableState error={!!error}>{error ?? t("loading")}</TableState> : (
        <>
          <div className="flex flex-col gap-3 md:flex-row md:items-start">
            <div className="min-w-0 flex-1">
              <p className="font-bold">{data.user.name}</p>
              <p className="text-sm text-[var(--muted)] font-medium">{formatAttemptTitle(tCommon, data.exam)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Chip tone={data.result.mode === "EXAM" ? "primary" : "warning"}>{t(`mode.${data.result.mode}`)}</Chip>
                {data.result.completedAt ? <Chip tone="success">{t("activity.completed")}</Chip> : <Chip>{t("activity.inProgress")}</Chip>}
                {data.result.submitReason ? <Chip tone={data.result.submitReason === "MANUAL" ? "muted" : "danger"}>{t(`activity.reason.${data.result.submitReason}`)}</Chip> : null}
              </div>
              <p className="mt-2 text-xs text-[var(--muted)] font-medium">
                {t("activity.started", { date: formatDateTime(data.result.startedAt, locale) })}
                {data.result.completedAt ? ` · ${t("activity.submitted", { date: formatDateTime(data.result.completedAt, locale) })}` : ""}
              </p>
            </div>
            <div className="text-right">
              {data.result.score !== null ? <p className={`text-3xl font-bold ${data.result.score >= data.passPercent ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{Math.round(data.result.score)}%</p> : null}
              <p className="text-xs text-[var(--muted)] font-medium">{t("activity.progress", { answered: data.result.answeredQuestions, total: data.result.totalQuestions, correct: data.result.correctAnswers })}</p>
            </div>
          </div>

          {Object.keys(data.subjectStats).length > 1 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--muted)]">{t("activity.bySubject")}</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(data.subjectStats).map(([name, stat]) => <Chip key={name}>{name} {stat.correct}/{stat.total}</Chip>)}
              </div>
            </div>
          ) : null}

          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyWrong} onChange={(event) => setOnlyWrong(event.target.checked)} />{t("activity.onlyWrong")}</label>
          <div ref={listRef} className="scroll-mt-4">
          <ol className="space-y-3">
            {answerPage.items.map((answer) => (
              <li key={answer.questionId} className="rounded-xl border border-[var(--border)] p-4 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <p><span className="font-semibold">{t("activity.questionNo", { number: answer.number })}</span> {answer.question}</p>
                  <span className={`shrink-0 font-bold ${answer.isCorrect ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>{answer.isCorrect === null ? "—" : answer.isCorrect ? "✓" : "✕"}</span>
                </div>
                <p className="mt-1 text-xs text-[var(--muted)] font-medium">{answer.subject}</p>
                <div className="mt-2 space-y-1">
                  <p className={answer.isCorrect ? "text-[var(--success)]" : answer.selectedChoice ? "text-[var(--danger)]" : "text-[var(--muted)] font-medium"}>
                    {t("activity.answer")}: {answer.selectedChoice?.text ?? t("activity.notAnswered")}
                  </p>
                  {answer.isCorrect ? null : <p className="text-[var(--success)]">{t("activity.correctAnswer")}: {answer.correctChoice?.text ?? "—"}</p>}
                  {answer.explanation ? <p className="text-xs text-[var(--muted)] font-medium">{t("activity.explanation")}: {answer.explanation}</p> : null}
                </div>
              </li>
            ))}
          </ol>
          </div>
          <ListPagination data={answerPage} onChange={goToPage} />
        </>
      )}
    </AdminModal>
  );
}

type StudentActivityData = {
  user: { id: number; name: string | null; email: string; username: string | null };
  passPercent: number;
  completedAttempts: number;
  inProgress: number;
  averageScore: number | null;
  passRate: number | null;
  lastActiveAt: string | null;
  last7Days: { date: string; count: number }[];
  completedThisWeek: number;
  weeklyGoal: number;
  weeklyProgress: number;
};

/** กิจกรรมของนักเรียน 1 คน: สรุป กราฟ 7 วัน เป้าหมายสัปดาห์ และประวัติทุกรอบ */
export function StudentActivity({ userId, onClose }: { userId: number; onClose: () => void }) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const { data, error } = useAdminData<StudentActivityData>(`users/${userId}`);

  const name = data ? data.user.name ?? data.user.email : "";
  const tiles = data ? [
    { label: t("activity.completedCount"), value: data.completedAttempts },
    { label: t("activity.inProgressCount"), value: data.inProgress },
    { label: t("activity.average"), value: data.averageScore === null ? "—" : `${data.averageScore}%` },
    { label: t("activity.passRate"), value: data.passRate === null ? "—" : `${data.passRate}%` },
    { label: t("activity.lastActive"), value: formatDate(data.lastActiveAt, locale), small: true },
  ] : [];

  return (
    <AdminModal wide title={data ? t("activity.studentTitle", { name }) : t("loading")} onClose={onClose} footer={<button type="button" className={ghostButton} onClick={onClose}>{t("close")}</button>}>
      {!data ? <TableState error={!!error}>{error ?? t("loading")}</TableState> : (
        <>
          <p className="text-sm text-[var(--muted)] font-medium">{data.user.email}{data.user.username ? ` · @${data.user.username}` : ""}</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-xl border border-[var(--border)] p-3">
                <p className="text-xs text-[var(--muted)] font-medium">{tile.label}</p>
                <p className={`mt-1 font-bold ${tile.small ? "text-sm" : "text-2xl"}`}>{tile.value}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
            <div className="rounded-xl border border-[var(--border)] p-4">
              <p className="mb-4 text-sm font-semibold">{t("activity.sevenDays")}</p>
              <DailyBars days={data.last7Days} />
            </div>
            <div className="rounded-xl border border-[var(--border)] p-4">
              <p className="text-sm font-semibold">{t("activity.weekly")}</p>
              <p className="mt-4 text-3xl font-bold">{data.completedThisWeek}<span className="text-base font-medium text-[var(--muted)]"> / {data.weeklyGoal}</span></p>
              <div className="mt-3 h-2 rounded-full bg-[var(--surface-soft)]"><div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${data.weeklyProgress}%` }} /></div>
              <p className="mt-2 text-xs text-[var(--muted)] font-medium">{t("activity.weeklyCount", { done: data.completedThisWeek, goal: data.weeklyGoal })}</p>
            </div>
          </div>
          <div className="space-y-3">
            <p className="text-sm font-semibold">{t("activity.history")}</p>
            <AttemptList userId={userId} />
          </div>
        </>
      )}
    </AdminModal>
  );
}
