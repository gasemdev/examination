"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import type { MissionKey, RankKey } from "@/lib/gamification-config";
import { pushLocationHash } from "@/modules/dashboard/hooks/useLocationHash";
import { http } from "@/services/http";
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

type MySummary = { totalPoints: number; rank: { key: RankKey; level: number }; badges: { key: MissionKey; count: number }[] };

/** ภารกิจที่ทำสำเร็จมากกว่ากี่สัปดาห์ถึงจะได้โชว์เหรียญบนการ์ดต้อนรับ (เกิน 3 สัปดาห์ = ตั้งแต่ 4 ครั้ง) */
const SHOWCASE_MORE_THAN_WEEKS = 3;

/** ยศ แต้ม และเหรียญของผู้ใช้ (ข้อมูลเดียวกับแท็บกิจกรรม) */
function useMySummary() {
  const locale = useLocale();
  const [data, setData] = useState<MySummary | null>(null);
  useEffect(() => {
    let cancelled = false;
    http<{ me: MySummary }>(`/api/activity?locale=${locale}`)
      .then((result) => { if (!cancelled) setData(result.me); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [locale]);
  return data;
}

/** เหรียญภารกิจที่ทำสำเร็จเกิน 3 สัปดาห์ โชว์ถาวรข้างปุ่มเริ่มทำข้อสอบ กดแล้วไปหน้าภารกิจ */
function BadgeShowcase({ badges }: { badges: MySummary["badges"] }) {
  const t = useTranslations("dashboard");
  const ta = useTranslations("activity");
  const earned = badges.filter((badge) => badge.count > SHOWCASE_MORE_THAN_WEEKS);
  if (earned.length === 0) return null;
  return (
    // จอใหญ่: ชิดขวาแถวเดียวกับปุ่ม / มือถือ-แท็บเล็ต: แถวที่สองกึ่งกลาง เรียงติดกัน มีหลายอันจนไม่พอที่ เหรียญจะย่อตัวเองลง
    <ul className="flex w-full min-w-0 items-center justify-center gap-1.5 lg:w-auto lg:min-w-[10rem] lg:flex-1 lg:justify-end" aria-label={t("badgeShowcase")}>
      {earned.map((badge) => {
        const label = t("badgeShowcaseTitle", { mission: ta(`missionNames.${badge.key}`), weeks: badge.count });
        return (
          <li key={badge.key} className="aspect-square min-w-0 shrink basis-8 [container-type:inline-size]">
            {/* เหรียญวงกลมเล็ก: ไอคอนภารกิจ + จำนวนสัปดาห์ที่สำเร็จที่มุม (ชื่อเต็มอยู่ใน title/aria) */}
            <button
              type="button"
              onClick={() => pushLocationHash("activity")}
              title={label}
              aria-label={label}
              className="relative grid size-full place-items-center rounded-full bg-[linear-gradient(145deg,#ffe08a,#f2a93b_55%,#b86d12)] text-[45cqw] shadow-[0_4px_12px_rgba(242,169,59,0.35)] ring-2 ring-white/20 transition hover:scale-110 hover:ring-white/50"
            >
              {ta(`missionIcons.${badge.key}`)}
              <span className="absolute -bottom-[12cqw] -right-[12cqw] min-w-[50cqw] rounded-full bg-[#25234c] px-[10cqw] text-[28cqw] font-bold leading-[50cqw] text-[#ffe08a] ring-1 ring-[#f2a93b]/60">{badge.count}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** ตรายศมุมขวาบนของการ์ดต้อนรับ: แสดงยศ/เลเวล/แต้มสะสม กดแล้วไปแท็บกิจกรรม (ภารกิจ) */
function RankEmblem({ data }: { data: MySummary | null }) {
  const t = useTranslations("dashboard");
  const ta = useTranslations("activity");
  const locale = useLocale();

  const rankName = data ? ta(`ranks.${data.rank.key}`) : "";
  const points = data ? data.totalPoints.toLocaleString(locale === "th" ? "th-TH" : "en-US") : "";

  return (
    <button
      type="button"
      onClick={() => pushLocationHash("activity")}
      disabled={!data}
      aria-label={data ? t("rankBadgeAria", { rank: rankName, points }) : t("rankBadgeTitle")}
      title={t("rankBadgeHint")}
      className="group absolute right-4 top-4 z-[2] flex flex-col items-center rounded-2xl p-2 text-center text-white transition hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none disabled:opacity-60 md:right-7 md:top-7 md:p-3"
    >
      <span className="relative grid size-14 place-items-center rounded-full bg-[linear-gradient(145deg,#ffe08a,#f2a93b_55%,#b86d12)] shadow-[0_8px_22px_rgba(242,169,59,0.35)] ring-2 ring-white/25 transition group-hover:scale-105 md:size-20">
        <span className="text-2xl leading-none md:text-4xl">🎖️</span>
        <span className="absolute -bottom-2 rounded-full bg-[#25234c] px-2 py-0.5 text-[10px] font-bold text-[#ffe08a] ring-1 ring-[#f2a93b]/60">Lv.{data?.rank.level ?? "–"}</span>
      </span>
      <span className="mt-3 max-w-[7.5rem] truncate text-xs font-bold md:text-sm">{data ? rankName : "\u00a0"}</span>
      <span className="text-[10px] text-[#cbc9dd] md:text-[11px]">{data ? ta("pointsUnit", { points }) : "\u00a0"}</span>
      <span className="mt-1 hidden text-[10px] font-semibold text-[#bdb8ff] group-hover:underline md:block">{t("rankBadgeHint")} →</span>
    </button>
  );
}

/** onStartExam: เปิด modal สอบจริงแบบสุ่มจากทุกชุด */
export function DashboardHero({ name, onStartExam, examTrack, examSchedule, latestScore, streakDays }: { name: string | null; onStartExam: () => void; examTrack: ExamScheduleTrack; examSchedule: ExamSchedule; latestScore: number | null; streakDays: number }) {
  const t = useTranslations("dashboard");
  // วันสอบจริง (แอดมินตั้งในแท็บกิจกรรม) จัดกลุ่มสายที่สอบเวลาเดียวกัน
  const groups = groupExamSchedule(examSchedule);
  const summary = useMySummary();
  return (
    <section id="overview" className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
      <div className="relative min-h-[320px] overflow-hidden rounded-2xl border border-[rgba(126,114,255,0.5)] bg-[linear-gradient(135deg,var(--hero-start)_0%,var(--hero-middle)_42%,var(--hero-end)_100%)] p-7 shadow-[0_18px_45px_rgba(0,0,0,0.22)] md:p-8">
        <RankEmblem data={summary} />
        {/* มือถือ: บรรทัดแรกเว้นที่ให้ตรายศมุมขวา แล้วหัวข้อใช้ความกว้างเต็มใต้ตรา; จอใหญ่เว้นขวาทั้งก้อน */}
        <div className="relative z-[1] max-w-xl md:pr-32"><p className="mb-3 min-h-[5.5rem] pr-28 text-xs font-semibold text-[#bdb8ff] md:min-h-0 md:pr-0">{t("learningCenter")}</p><h1 className="max-w-lg text-3xl font-bold leading-[1.08] tracking-tight text-white md:text-4xl">{t("welcome", { name: name ?? "Student" })}<br />{t("continuePractice")}</h1><p className="mt-4 max-w-md text-sm leading-6 text-[#cbc9dd]">{t("dashboardDescription")}</p></div>
        {/* ปุ่มเริ่มทำข้อสอบ + เหรียญโชว์: ใช้ความกว้างเต็มการ์ด เหรียญกระจายเต็มพื้นที่ที่เหลือ (จอแคบตกลงแถวใหม่แล้วเต็มแถว) */}
        <div className="relative z-[1] mt-14 flex flex-wrap items-center gap-3"><button type="button" onClick={onStartExam} className="inline-flex shrink-0 items-center rounded-lg bg-white px-5 py-3 text-sm font-bold text-[#25234c] transition hover:bg-[#e9e7ff]">{t("startExam")} <span className="ml-3">→</span></button>{summary ? <BadgeShowcase badges={summary.badges} /> : null}</div>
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
