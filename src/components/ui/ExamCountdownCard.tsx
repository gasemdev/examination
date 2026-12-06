"use client";

import { useLocale, useTranslations } from "next-intl";

import type { ExamScheduleTrack } from "@/config/exam-schedule";
import { formatExamDateShort, useCountdown } from "@/modules/dashboard/hooks/useCountdown";

const pad = (value: number | undefined) => (value === undefined ? "--" : String(value).padStart(2, "0"));

const TRACK_KEYS: Record<ExamScheduleTrack, "administrationSets" | "evidenceSets" | "operationsSets"> = {
  ADMINISTRATION: "administrationSets",
  FORENSIC: "evidenceSets",
  OPERATIONS: "operationsSets",
};

/** ชื่อสายที่สอบวันเดียวกัน เช่น [“สายอำนวยการ”, “พิสูจน์หลักฐาน”] (ภาษาไทยตัดคำว่า “สาย” ซ้ำของสายที่ตามมา) แสดงคั่นด้วย “ / ” และตัดบรรทัดได้เฉพาะตรงตัวคั่น */
export function useTrackGroupLabel() {
  const t = useTranslations("dashboard");
  return (tracks: ExamScheduleTrack[]) => tracks.map((track, index) => {
    const label = t(TRACK_KEYS[track]);
    return index > 0 ? label.replace(/^สาย/, "") : label;
  });
}

/** หัวการ์ดวันสอบ: ⏳ ชื่อสาย และ “วันสอบ · 29 พ.ย. 2569” */
export function ExamDateHeading({ tracks, examAt, size = "md" }: { tracks: ExamScheduleTrack[]; examAt: string | null; size?: "sm" | "md" }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const label = useTrackGroupLabel();
  return (
    <div className="min-w-0">
      <p className={`flex items-start gap-1.5 font-bold leading-snug text-[var(--foreground)] ${size === "sm" ? "text-xs" : "text-sm"}`}><span aria-hidden>⏳</span><span>{label(tracks).map((name, index) => <span key={name}>{index > 0 && " / "}<span className="whitespace-nowrap">{name}</span></span>)}</span></p>
      <p className={`mt-1 font-medium text-[var(--muted)] ${size === "sm" ? "text-[12px]" : "text-xs"}`}>{t("examDateLabel")} · <strong className="font-bold text-[var(--foreground)]">{examAt ? formatExamDateShort(examAt, locale) : "–"}</strong></p>
    </div>
  );
}

/** การ์ดนับถอยหลังถึงวันสอบจริง (หน้า login) */
export function ExamCountdownCard({ tracks, examAt }: { tracks: ExamScheduleTrack[]; examAt: string | null }) {
  const landing = useTranslations("landing");
  const countdown = useCountdown(examAt);
  const tile = "rounded-md bg-[var(--tile-background)] py-2 text-center text-xs font-bold tabular-nums text-[var(--foreground)]";
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-left">
      <div className="min-h-[3.2em]"><ExamDateHeading tracks={tracks} examAt={examAt} size="sm" /></div>
      <strong className="mt-2 block text-2xl tabular-nums text-[#8e82ff]">{countdown ? countdown.days : "--"} <small className="text-[12px] text-[var(--muted)] font-medium">{landing("days")}</small></strong>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <span className={tile}>{pad(countdown?.hours)}<small className="block text-[11px] font-medium text-[var(--muted)]">{landing("hours")}</small></span>
        <span className={tile}>{pad(countdown?.minutes)}<small className="block text-[11px] font-medium text-[var(--muted)]">{landing("minutes")}</small></span>
        <span className={tile}>{pad(countdown?.seconds)}<small className="block text-[11px] font-medium text-[var(--muted)]">{landing("seconds")}</small></span>
      </div>
    </div>
  );
}
