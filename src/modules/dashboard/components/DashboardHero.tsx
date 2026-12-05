"use client";

import { useLocale, useTranslations } from "next-intl";

import { groupExamSchedule, type ExamSchedule, type ExamScheduleTrack } from "@/config/exam-schedule";
import { formatExamDate, useCountdown } from "@/modules/dashboard/hooks/useCountdown";

const TRACK_LABEL: Record<ExamScheduleTrack, "administrationSets" | "evidenceSets" | "operationsSets"> = {
  ADMINISTRATION: "administrationSets",
  FORENSIC: "evidenceSets",
  OPERATIONS: "operationsSets",
};

const pad = (value: number | undefined) => (value === undefined ? "--" : String(value).padStart(2, "0"));

/** การ์ดนับถอยหลังของสายกลุ่มหนึ่ง active = มีสายที่นักเรียนเลือกอยู่ (ขอบสีม่วง) */
function CountdownCard({ examAt, tracks, active }: { examAt: string; tracks: ExamScheduleTrack[]; active: boolean }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const countdown = useCountdown(examAt);
  const tile = "rounded-lg bg-[var(--tile-background)] py-2.5 text-center text-base font-bold tabular-nums";
  return (
    <div className={`app-panel flex min-h-[208px] flex-col justify-between gap-4 p-5 ${active ? "border-[var(--primary-bright)]!" : ""}`}>
      <div>
        <p className="text-xs text-[var(--muted)]">{t("examCountdown")}</p>
        <p className="mt-1 min-h-[2.6em] text-xs font-semibold leading-[1.3] text-[var(--primary-bright)]">{tracks.map((track) => t(TRACK_LABEL[track])).join(" / ")}</p>
        <div className="mt-3 flex items-baseline gap-2"><strong className="text-4xl font-bold tracking-tight tabular-nums">{countdown ? countdown.days : "--"}</strong><span className="text-sm text-[var(--muted)]">{t("days")}</span></div>
        <p className="mt-2 text-xs text-[var(--muted)]">{countdown?.passed ? t("examDayReached") : t("examDate", { date: formatExamDate(examAt, locale) })}</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <span className={tile}>{pad(countdown?.hours)}<small className="block text-[9px] font-normal text-[var(--muted)]">{t("hoursUnit")}</small></span>
        <span className={tile}>{pad(countdown?.minutes)}<small className="block text-[9px] font-normal text-[var(--muted)]">{t("minutesUnit")}</small></span>
        <span className={tile}>{pad(countdown?.seconds)}<small className="block text-[9px] font-normal text-[var(--muted)]">{t("secondsUnit")}</small></span>
      </div>
    </div>
  );
}

/** onStartExam: เปิด modal สอบจริงแบบสุ่มจากทุกชุด */
export function DashboardHero({ name, onStartExam, examTrack, examSchedule, latestScore, streakDays }: { name: string | null; onStartExam: () => void; examTrack: ExamScheduleTrack; examSchedule: ExamSchedule; latestScore: number | null; streakDays: number }) {
  const t = useTranslations("dashboard");
  // วันสอบจริง (แอดมินตั้งในแท็บกิจกรรม) จัดกลุ่มสายที่สอบเวลาเดียวกัน
  const groups = groupExamSchedule(examSchedule);
  return (
    <section id="overview" className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
      <div className="relative min-h-[320px] overflow-hidden rounded-2xl border border-[rgba(126,114,255,0.5)] bg-[linear-gradient(135deg,var(--hero-start)_0%,var(--hero-middle)_42%,var(--hero-end)_100%)] p-7 shadow-[0_18px_45px_rgba(0,0,0,0.22)] md:p-8">
        <div className="relative z-[1] max-w-xl"><p className="mb-3 text-xs font-semibold text-[#bdb8ff]">{t("learningCenter")}</p><h1 className="max-w-lg text-3xl font-bold leading-[1.08] tracking-tight text-white md:text-4xl">{t("welcome", { name: name ?? "Student" })}<br />{t("continuePractice")}</h1><p className="mt-4 max-w-md text-sm leading-6 text-[#cbc9dd]">{t("dashboardDescription")}</p><button type="button" onClick={onStartExam} className="mt-14 inline-flex items-center rounded-lg bg-white px-5 py-3 text-sm font-bold text-[#25234c] transition hover:bg-[#e9e7ff]">{t("startExam")} <span className="ml-3">→</span></button></div>
        <div className="absolute -right-20 -top-24 size-80 rounded-full border border-white/10 bg-white/5" />
      </div>
      <div className="grid gap-4">
        {/* วันสอบจริง: สายที่สอบวันเดียวกันรวมเป็นการ์ดเดียว (ปกติ อำนวยการ+พิสูจน์หลักฐาน | ปราบปราม) วางคู่กัน */}
        <div className={`grid gap-4 ${groups.length > 1 ? "sm:grid-cols-2" : ""}`}>
          {groups.map((group) => <CountdownCard key={group.examAt} examAt={group.examAt} tracks={group.tracks} active={group.tracks.includes(examTrack)} />)}
        </div>
        <div className="grid grid-cols-[1fr_190px] gap-4"><div className="app-panel flex flex-col justify-center border-[var(--success-tile-border)]! bg-[var(--success-tile)]! p-6"><strong className="text-2xl text-[var(--success)]">• {latestScore === null ? "–" : `${Math.round(latestScore)}%`}</strong><span className="mt-1 text-xs text-[var(--success-tile-text)]">{t("currentStreak")}</span></div><div className="app-panel flex flex-col items-center justify-center border-[var(--warning-tile-border)]! bg-[var(--warning-tile)]! p-4"><strong className="text-2xl text-[var(--warning)]">🔥 {streakDays}</strong><span className="mt-1 text-xs text-[var(--warning-tile-text)]">{t("streakDays")}</span></div></div>
      </div>
    </section>
  );
}
