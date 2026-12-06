"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { PageErrorState, PageLoadingState } from "@/components/ui/PageState";
import { http } from "@/services/http";
import { pushLocationHash } from "@/modules/dashboard/hooks/useLocationHash";
import { missionPercent, type MissionKey, type RankKey } from "@/lib/gamification-config";

type ActivityData = {
  weekStart: string;
  weekEnd: string;
  leaderboard: { position: number; name: string; points: number; rank: RankKey; isMe: boolean }[];
  me: {
    /** อันดับเมื่ออยู่ในตาราง (null = ไม่ติดอันดับ) */
    position: number | null;
    weekPoints: number;
    totalPoints: number;
    rank: { key: RankKey; level: number; nextKey: RankKey | null; nextPoints: number | null; currentPoints: number };
    missions: { key: MissionKey; target: number; bonus: number; progress: number; done: boolean; average?: number; rounds?: number; minRounds?: number }[];
    badges: { key: MissionKey; count: number }[];
  };
  rules: { minQuestions: number; passPercent: number; passBonus: number; excellentPercent: number; excellentBonus: number };
};

const MEDALS = ["🥇", "🥈", "🥉"];


/** แท็บกิจกรรมของนักเรียน: ยศ แต้มสัปดาห์นี้ ตารางอันดับ ภารกิจประจำสัปดาห์ และเหรียญตรา */
export function ActivityBoard() {
  const t = useTranslations("activity");
  const locale = useLocale();
  const [data, setData] = useState<ActivityData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    http<ActivityData>(`/api/activity?locale=${locale}`)
      .then((result) => { if (!cancelled) setData(result); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [locale]);

  if (error) return <PageErrorState>{t("loadError")}</PageErrorState>;
  if (!data) return <PageLoadingState>{t("loading")}</PageLoadingState>;

  const { me } = data;
  const dateFormat = (value: string) => new Date(value).toLocaleDateString(locale === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });
  const rankSpan = me.rank.nextPoints === null ? 1 : me.rank.nextPoints - me.rank.currentPoints;
  const rankProgress = me.rank.nextPoints === null ? 100 : Math.round(((me.totalPoints - me.rank.currentPoints) / rankSpan) * 100);

  return (
    <section className="space-y-4">
      <button type="button" onClick={() => pushLocationHash("")} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--muted)] transition hover:border-[var(--primary-bright)] hover:text-[var(--foreground)]">← {t("back")}</button>
      <div><h2 className="text-2xl font-bold">{t("title")}</h2><p className="mt-1 text-sm text-[var(--muted)] font-medium">{t("description")}</p></div>

      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className="app-panel flex items-center gap-5 p-6">
          <div className="grid size-20 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(135deg,var(--primary),#f2a93b)] text-center text-white shadow-lg">
            <span className="text-3xl leading-none">🎖️</span>
            <span className="text-[12px] font-bold">Lv.{me.rank.level}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[var(--muted)]">{t("myRank")}</p>
            <p className="mt-0.5 text-xl font-bold">{t(`ranks.${me.rank.key}`)}</p>
            <p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("totalPoints", { points: me.totalPoints.toLocaleString() })}</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-soft)]"><div className="h-full rounded-full bg-[var(--warning)]" style={{ width: `${rankProgress}%` }} /></div>
            <p className="mt-1.5 text-[13px] text-[var(--muted)] font-medium">{me.rank.nextKey && me.rank.nextPoints !== null ? t("nextRank", { points: (me.rank.nextPoints - me.totalPoints).toLocaleString(), rank: t(`ranks.${me.rank.nextKey}`) }) : t("maxRank")}</p>
          </div>
        </div>
        {/* แต้มสัปดาห์นี้ ติดอันดับในตารางค่อยแสดงถ้วยและอันดับ */}
        <div className="app-panel flex items-center justify-between gap-4 p-6">
          <div><p className="text-xs font-semibold text-[var(--muted)]">{t("weekPoints")}</p><p className="mt-2 text-3xl font-bold text-[var(--warning)]">{me.weekPoints.toLocaleString()}</p></div>
          {me.position ? <div className="flex shrink-0 flex-col items-center"><span className="text-5xl leading-none">{MEDALS[me.position - 1] ?? "🏆"}</span><span className="mt-1 text-sm font-bold">{t("positionBadge", { position: me.position })}</span></div> : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="app-panel p-6">
          <div className="mb-4 flex items-baseline justify-between gap-3"><h3 className="font-bold">🏆 {t("leaderboard")}</h3><span className="text-xs text-[var(--muted)] font-medium">{t("week", { start: dateFormat(data.weekStart), end: dateFormat(data.weekEnd) })}</span></div>
          {data.leaderboard.length === 0 ? <p className="py-6 text-center text-sm text-[var(--muted)] font-medium">{t("empty")}</p> : (
            <ol className="space-y-2">
              {data.leaderboard.map((row, index) => (
                <li key={index} className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${row.isMe ? "border-[var(--primary-bright)] bg-[rgba(102,88,232,0.14)]" : "border-[var(--border)]"}`}>
                  <span className="w-8 shrink-0 text-center text-lg font-bold">{MEDALS[row.position - 1] ?? <span className="text-sm text-[var(--muted)] font-medium">#{row.position}</span>}</span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{row.name}{row.isMe ? <span className="ml-2 rounded-md bg-[var(--primary)] px-1.5 py-0.5 text-[12px] text-white">{t("you")}</span> : null}</p><p className="text-[13px] text-[var(--muted)] font-medium">🎖️ {t(`ranks.${row.rank}`)}</p></div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-[var(--warning)]">{t("pointsUnit", { points: row.points.toLocaleString() })}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="space-y-4">
          <div className="app-panel p-6">
            <h3 className="mb-4 font-bold">🎯 {t("missions")}</h3>
            <ul className="space-y-3">
              {me.missions.map((mission) => (
                <li key={mission.key} className={`rounded-xl border p-3 ${mission.done ? "border-[var(--success)] bg-[rgba(143,227,77,0.08)]" : "border-[var(--border)]"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0"><p className="text-sm font-semibold">{t(`missionIcons.${mission.key}`)} {t(`missionNames.${mission.key}`)}</p><p className="mt-0.5 text-[13px] text-[var(--muted)] font-medium">{t(`missionDescriptions.${mission.key}`, { target: mission.target, min: data.rules.minQuestions, rounds: mission.minRounds ?? 1 })}</p></div>
                    <span className={`shrink-0 text-xs font-bold ${mission.done ? "text-[var(--success)]" : "text-[var(--warning)]"}`}>{mission.done ? t("missionDone") : t("missionBonus", { bonus: mission.bonus })}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-soft)]"><div className={`h-full rounded-full ${mission.done ? "bg-[var(--success)]" : "bg-[var(--primary-bright)]"}`} style={{ width: `${missionPercent(mission)}%` }} /></div><span className="text-[12px] tabular-nums text-[var(--muted)] font-medium">{mission.minRounds !== undefined ? t("missionAverage", { average: mission.average ?? 0, rounds: mission.rounds ?? 0, minRounds: mission.minRounds }) : `${mission.progress}/${mission.target}`}</span></div>
                </li>
              ))}
            </ul>
          </div>
          <div className="app-panel p-6">
            <h3 className="mb-4 font-bold">🏵️ {t("badges")}</h3>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
              {me.badges.map((badge) => (
                <div key={badge.key} title={badge.count ? t(`missionNames.${badge.key}`) : `${t(`missionNames.${badge.key}`)} · ${t("badgeLocked")}`} className={`flex flex-col items-center rounded-xl border border-[var(--border)] p-2 text-center ${badge.count ? "" : "opacity-35 grayscale"}`}>
                  <span className="text-2xl">{t(`missionIcons.${badge.key}`)}</span>
                  <span className="mt-1 line-clamp-2 text-[11px] leading-tight text-[var(--muted)] font-medium">{t(`missionNames.${badge.key}`)}</span>
                  <span className="mt-0.5 text-[12px] font-bold">{badge.count ? t("badgeCount", { count: badge.count }) : "—"}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <p className="text-[13px] leading-5 text-[var(--muted)] font-medium">💡 {t("howPoints", { min: data.rules.minQuestions, pass: data.rules.passPercent, passBonus: data.rules.passBonus, excellent: data.rules.excellentPercent, excellentBonus: data.rules.excellentBonus })}</p>
    </section>
  );
}
