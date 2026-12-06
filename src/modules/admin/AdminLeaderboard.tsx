"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SearchOutlined } from "@ant-design/icons";

import { ListPagination, usePageState } from "@/components/ui/Pagination";
import { localizedName } from "@/lib/display-name";
import { missionPercent, type MissionKey, type RankKey } from "@/lib/gamification-config";
import type { Paged } from "@/lib/pagination";
import { Chip, formatDate, inputClass, TableState, useAdminData } from "@/modules/admin/admin-ui";

type LeaderRow = {
  id: number; name: string | null; nameEn: string | null; email: string;
  /** อันดับสัปดาห์นี้ (null = ยังไม่มีแต้มสัปดาห์นี้) */
  position: number | null;
  points: number; totalPoints: number; rank: RankKey; missionsDone: MissionKey[]; badges: number;
  rankInfo: { key: RankKey; level: number; nextKey: RankKey | null; nextPoints: number | null; currentPoints: number };
  missions: { key: MissionKey; target: number; bonus: number; progress: number; done: boolean; average?: number; rounds?: number; minRounds?: number }[];
  badgeCounts: { key: MissionKey; count: number }[];
  attempts: number;
};
type LeaderStats = {
  students: number; activeThisWeek: number; weekPoints: number; averageWeekPoints: number; topWeekPoints: number; totalBadges: number;
  missions: { key: MissionKey; done: number; bonus: number; target: number }[];
  ranks: { key: RankKey; minPoints: number; count: number }[];
};
type LeaderPage = Paged<LeaderRow> & { weekStart: string; stats: LeaderStats };

const MEDALS = ["🥇", "🥈", "🥉"];
/** นักเรียนเห็นตารางอันดับเท่านี้ (ตรงกับ LEADERBOARD_SIZE ใน /api/activity) */
const STUDENT_BOARD_SIZE = 7;

/** แท็บอันดับและภารกิจของแอดมิน: นักเรียนทุกคนพร้อมชื่อจริง แต้มสัปดาห์นี้ แต้มสะสม ยศ ภารกิจที่สำเร็จ และจำนวนเหรียญ */
export function AdminLeaderboard() {
  const t = useTranslations("admin.leaderboard");
  const ta = useTranslations("activity");
  const locale = useLocale();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const { page, goToPage, listRef } = usePageState(query);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams({ page: String(page) });
  if (query) params.set("q", query);
  const { data, error } = useAdminData<LeaderPage>(`leaderboard?${params}`);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{t("title")}</h2>
          <p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("description")}{data ? ` · ${t("weekFrom", { date: formatDate(data.weekStart, locale) })}` : ""}</p>
        </div>
      </div>

      {data ? <LeaderStatsPanel stats={data.stats} /> : null}

      {/* ช่องค้นหาอยู่ติดรายการอันดับ (ค้นเฉพาะรายชื่อด้านล่าง ไม่กระทบสถิติด้านบน) */}
      <div ref={listRef} className="flex scroll-mt-32 flex-wrap items-end justify-between gap-3 pt-2">
        <div className="min-w-0">
          <h3 className="font-bold">🏆 {t("listTitle")}</h3>
          <p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("listHint", { size: STUDENT_BOARD_SIZE })}</p>
        </div>
        <label className="relative w-full sm:w-72">
          <SearchOutlined className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] font-medium" />
          <input type="search" aria-label={t("search")} className={`${inputClass} pl-9`} placeholder={t("search")} value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
      </div>

      <div className="app-panel overflow-hidden">
        {error ? <TableState error>{error}</TableState> : !data ? <TableState>{t("loading")}</TableState> : data.items.length === 0 ? <TableState>{t("empty")}</TableState> : (
          <ul className="divide-y divide-[var(--border)]">
            {data.items.map((row) => (
              <li key={row.id}>
              <button type="button" onClick={() => setOpenId(openId === row.id ? null : row.id)} aria-expanded={openId === row.id} className={`w-full text-left transition hover:bg-[var(--surface-soft)] grid grid-cols-[3rem_1fr_auto] items-center gap-x-4 gap-y-2 px-5 py-4 text-sm lg:grid-cols-[3rem_1.4fr_1fr_1.2fr_6rem] lg:px-6 ${row.position !== null && row.position <= STUDENT_BOARD_SIZE ? "bg-[rgba(245,170,58,0.05)]" : ""}`}>
                <span className="text-center text-lg font-bold">{row.position === null ? <span className="text-sm text-[var(--muted)] font-medium">—</span> : MEDALS[row.position - 1] ?? <span className="text-sm">#{row.position}</span>}</span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{localizedName(row, locale) ?? row.email}</p>
                  <p className="truncate text-xs text-[var(--muted)] font-medium">{row.email}</p>
                </div>
                <div className="text-right lg:order-last">
                  <p className="font-bold tabular-nums text-[var(--warning)]">{ta("pointsUnit", { points: row.points.toLocaleString() })}</p>
                  <p className="text-[13px] text-[var(--muted)] font-medium">{t("total", { points: row.totalPoints.toLocaleString() })}</p>
                </div>
                <p className="col-span-3 text-xs lg:col-span-1">🎖️ {ta(`ranks.${row.rank}`)}<span className="ml-2 text-[var(--muted)] font-medium">🏵️ {row.badges}</span></p>
                <div className="col-span-3 flex flex-wrap gap-1 lg:col-span-1">
                  {row.missionsDone.length === 0 ? <span className="text-xs text-[var(--muted)] font-medium">{t("noMissions")}</span> : row.missionsDone.map((key) => <Chip key={key} tone="success">{ta(`missionIcons.${key}`)} {ta(`missionNames.${key}`)}</Chip>)}
                </div>
              </button>
              {openId === row.id ? <PlayerDetail row={row} /> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
      {data ? <ListPagination data={data} onChange={goToPage} /> : null}
    </section>
  );
}

/** การ์ดสถิติภาพรวม: จำนวนผู้เล่น แต้ม ภารกิจที่สำเร็จ และการกระจายยศ */
function LeaderStatsPanel({ stats }: { stats: LeaderStats }) {
  const t = useTranslations("admin.leaderboard");
  const ta = useTranslations("activity");
  const cards = [
    { label: t("statStudents"), value: stats.students.toLocaleString() },
    { label: t("statActive"), value: `${stats.activeThisWeek.toLocaleString()} / ${stats.students.toLocaleString()}` },
    { label: t("statWeekPoints"), value: stats.weekPoints.toLocaleString(), note: t("statAverage", { points: stats.averageWeekPoints.toLocaleString() }) },
    { label: t("statTop"), value: ta("pointsUnit", { points: stats.topWeekPoints.toLocaleString() }) },
    { label: t("statBadges"), value: `🏵️ ${stats.totalBadges.toLocaleString()}` },
  ];
  const maxRank = Math.max(1, ...stats.ranks.map((rank) => rank.count));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {cards.map((card) => (
          <div key={card.label} className="app-panel p-4">
            <p className="text-xs font-semibold text-[var(--muted)]">{card.label}</p>
            <p className="mt-1.5 text-xl font-bold tabular-nums">{card.value}</p>
            {card.note ? <p className="mt-0.5 text-[13px] text-[var(--muted)] font-medium">{card.note}</p> : null}
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="app-panel p-5">
          <h3 className="mb-3 text-sm font-bold">🎯 {t("missionStats")}</h3>
          <ul className="space-y-2.5">
            {stats.missions.map((mission) => (
              <li key={mission.key}>
                <div className="flex items-center justify-between gap-2 text-xs"><span className="font-semibold">{ta(`missionIcons.${mission.key}`)} {ta(`missionNames.${mission.key}`)}</span><span className="text-[var(--muted)] font-medium">{t("missionStatLine", { done: mission.done, total: stats.students, bonus: mission.bonus })}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface-soft)]"><div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${stats.students ? Math.round((mission.done / stats.students) * 100) : 0}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
        <div className="app-panel p-5">
          <h3 className="mb-3 text-sm font-bold">🎖️ {t("rankStats")}</h3>
          <ul className="space-y-1.5">
            {stats.ranks.map((rank, index) => (
              <li key={rank.key} className="grid grid-cols-[8.5rem_1fr_3rem] items-center gap-2 text-xs">
                <span className="truncate" title={t("rankFrom", { points: rank.minPoints.toLocaleString() })}><span className="text-[var(--muted)] font-medium">Lv.{index + 1}</span> {ta(`ranks.${rank.key}`)}</span>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-soft)]"><div className="h-full rounded-full bg-[var(--warning)]" style={{ width: `${Math.round((rank.count / maxRank) * 100)}%` }} /></div>
                <span className="text-right tabular-nums text-[var(--muted)] font-medium">{t("people", { count: rank.count })}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** รายละเอียดรายคน: ยศและความคืบหน้าสู่ยศถัดไป ภารกิจสัปดาห์นี้ และเหรียญตราสะสม */
function PlayerDetail({ row }: { row: LeaderRow }) {
  const t = useTranslations("admin.leaderboard");
  const ta = useTranslations("activity");
  const { rankInfo } = row;
  const span = rankInfo.nextPoints === null ? 1 : rankInfo.nextPoints - rankInfo.currentPoints;
  const progress = rankInfo.nextPoints === null ? 100 : Math.round(((row.totalPoints - rankInfo.currentPoints) / span) * 100);
  return (
    <div className="grid gap-4 border-t border-[var(--border)] bg-[var(--surface-soft)]/40 px-5 py-4 text-sm lg:grid-cols-3 lg:px-6">
      <div>
        <p className="text-xs font-semibold text-[var(--muted)]">{t("detailRank", { level: rankInfo.level })}</p>
        <p className="mt-0.5 font-bold">🎖️ {ta(`ranks.${rankInfo.key}`)}</p>
        <p className="mt-1 text-xs text-[var(--muted)] font-medium">{ta("totalPoints", { points: row.totalPoints.toLocaleString() })}</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-soft)]"><div className="h-full rounded-full bg-[var(--warning)]" style={{ width: `${progress}%` }} /></div>
        <p className="mt-1 text-[13px] text-[var(--muted)] font-medium">{rankInfo.nextKey && rankInfo.nextPoints !== null ? ta("nextRank", { points: (rankInfo.nextPoints - row.totalPoints).toLocaleString(), rank: ta(`ranks.${rankInfo.nextKey}`) }) : ta("maxRank")}</p>
        <p className="mt-2 text-[13px] text-[var(--muted)] font-medium">{t("detailAttempts", { count: row.attempts })}</p>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold text-[var(--muted)]">{t("detailMissions")}</p>
        <ul className="space-y-1.5">
          {row.missions.map((mission) => (
            <li key={mission.key} className="grid grid-cols-[1fr_5.5rem] items-center gap-2 text-xs">
              <div className="min-w-0">
                <p className="truncate">{ta(`missionIcons.${mission.key}`)} {ta(`missionNames.${mission.key}`)}</p>
                <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-[var(--surface-soft)]"><div className={`h-full rounded-full ${mission.done ? "bg-[var(--success)]" : "bg-[var(--primary-bright)]"}`} style={{ width: `${missionPercent(mission)}%` }} /></div>
              </div>
              <span className={`text-right tabular-nums ${mission.done ? "font-bold text-[var(--success)]" : "text-[var(--muted)] font-medium"}`}>{mission.done ? "✓" : mission.minRounds !== undefined ? `${mission.average ?? 0}% · ${mission.rounds ?? 0}/${mission.minRounds}` : `${mission.progress}/${mission.target}`}</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold text-[var(--muted)]">{t("detailBadges")}</p>
        <div className="grid grid-cols-3 gap-1.5">
          {row.badgeCounts.map((badge) => (
            <div key={badge.key} title={ta(`missionNames.${badge.key}`)} className={`flex flex-col items-center rounded-lg border border-[var(--border)] p-1.5 ${badge.count ? "" : "opacity-35 grayscale"}`}>
              <span className="text-lg">{ta(`missionIcons.${badge.key}`)}</span>
              <span className="text-[12px] font-bold">{badge.count ? ta("badgeCount", { count: badge.count }) : "—"}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
