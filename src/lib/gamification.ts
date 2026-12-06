import { thaiDayKey, thaiDayStart } from "@/lib/activity";
import { MISSION_KEYS, missionRounds, RANK_KEYS, type GamificationConfig, type MissionKey } from "@/lib/gamification-config";

/**
 * แต้ม ภารกิจ เหรียญตรา และยศของนักเรียน คำนวณจากผลสอบที่ส่งแล้วทั้งหมด (ไม่เก็บแยกในฐานข้อมูล)
 * - แต้ม: ตอบถูกข้อละ 1 แต้ม + โบนัสรอบที่ทำคะแนนดี + โบนัสภารกิจประจำสัปดาห์
 * - อันดับ: แต้มของสัปดาห์นี้ (จันทร์–อาทิตย์ เวลาไทย) เริ่มนับใหม่ทุกสัปดาห์
 * - ยศ: จากแต้มสะสมทุกสัปดาห์รวมกัน
 * - เหรียญตรา: ทำภารกิจสำเร็จในสัปดาห์ใดได้ 1 เหรียญ (นับจำนวนครั้งที่ได้)
 * ตัวเลขทั้งหมดแอดมินปรับได้ (GamificationConfig เก็บใน AppSetting) เปลี่ยนแล้วคิดแต้มย้อนหลังใหม่ทั้งหมด
 */

export type ScoredAttempt = {
  score: number;
  /** EXAM = สอบจริงจับเวลา */
  mode: "EXAM" | "PRACTICE";
  isDaily: boolean;
  completedAt: Date;
  totalQuestions: number;
  correctAnswers: number;
};

export * from "@/lib/gamification-config";

const averageScore = (attempts: ScoredAttempt[]) => (attempts.length ? Math.round(attempts.reduce((sum, attempt) => sum + attempt.score, 0) / attempts.length) : 0);

/**
 * ความคืบหน้าของภารกิจในสัปดาห์ (attempts = รอบที่ส่งในสัปดาห์นั้น)
 * ภารกิจด้านคะแนน: ต้องส่งครบจำนวนรอบขั้นต่ำ และคะแนนเฉลี่ยของทุกรอบที่นับต้องถึงเป้า
 */
function missionProgress(key: MissionKey, attempts: ScoredAttempt[], config: GamificationConfig) {
  const target = config.missions[key].target;
  const counted = attempts.filter((attempt) => attempt.totalQuestions >= config.minQuestions);
  if (key === "pass" || key === "excellent" || key === "examPass") {
    const scored = key === "examPass" ? counted.filter((attempt) => attempt.mode === "EXAM" && !attempt.isDaily) : counted;
    const minRounds = missionRounds(config, key);
    const average = averageScore(scored);
    return { progress: Math.min(average, target), done: scored.length >= minRounds && average >= target, average, rounds: scored.length, minRounds };
  }
  const value = key === "daily"
    ? new Set(attempts.filter((attempt) => attempt.isDaily).map((attempt) => thaiDayKey(attempt.completedAt))).size
    : key === "frequent"
      // สอบบ่อย: นับรอบที่ส่ง (เฉพาะรอบที่มีข้อถึงขั้นต่ำ กันกดส่งรอบละ 1–2 ข้อ)
      ? counted.length
      : attempts.reduce((sum, attempt) => sum + attempt.correctAnswers, 0);
  return { progress: Math.min(value, target), done: value >= target };
}

export const enabledMissions = (config: GamificationConfig) => MISSION_KEYS.filter((key) => config.missions[key].enabled);

export function rankFor(totalPoints: number, config: GamificationConfig) {
  const index = Math.max(0, config.rankPoints.findLastIndex((points) => totalPoints >= points));
  const nextPoints = config.rankPoints[index + 1] ?? null;
  return {
    key: RANK_KEYS[index],
    level: index + 1,
    nextKey: nextPoints === null ? null : RANK_KEYS[index + 1],
    nextPoints,
    currentPoints: config.rankPoints[index],
  };
}

/** แต้มของรอบเดียว: ตอบถูกข้อละ 1 + โบนัสผ่านเกณฑ์ / คะแนนดีเยี่ยม */
export function attemptPoints(attempt: ScoredAttempt, config: GamificationConfig) {
  let points = attempt.correctAnswers;
  if (attempt.totalQuestions < config.minQuestions) return points;
  if (attempt.score >= config.passPercent) points += config.passBonus;
  if (attempt.score >= config.excellentPercent) points += config.excellentBonus;
  return points;
}

/** จุดเริ่มสัปดาห์ (วันจันทร์ 00:00 เวลาไทย) ที่ date อยู่ */
export function thaiWeekStart(date: Date) {
  const thai = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const daysSinceMonday = (thai.getUTCDay() + 6) % 7;
  return thaiDayStart(thaiDayKey(new Date(date.getTime() - daysSinceMonday * 24 * 60 * 60 * 1000)));
}

/** แต้มและภารกิจของสัปดาห์เดียว (attempts = รอบที่ส่งในสัปดาห์นั้น) ภารกิจที่ปิดไว้ไม่แสดงและไม่ให้แต้ม */
export function weekSummary(attempts: ScoredAttempt[], config: GamificationConfig) {
  const missions = enabledMissions(config).map((key) => {
    const { target, bonus } = config.missions[key];
    return { key, target, bonus, ...missionProgress(key, attempts, config) };
  });
  const points = attempts.reduce((sum, attempt) => sum + attemptPoints(attempt, config), 0) + missions.reduce((sum, mission) => sum + (mission.done ? mission.bonus : 0), 0);
  return { points, missions };
}

/** สรุปทั้งหมดของนักเรียน 1 คน: แต้มสัปดาห์นี้ ภารกิจสัปดาห์นี้ แต้มสะสม ยศ และเหรียญที่ได้ */
export function playerSummary(attempts: ScoredAttempt[], config: GamificationConfig, now = new Date()) {
  const byWeek = new Map<number, ScoredAttempt[]>();
  for (const attempt of attempts) {
    const week = thaiWeekStart(attempt.completedAt).getTime();
    byWeek.set(week, [...(byWeek.get(week) ?? []), attempt]);
  }
  const keys = enabledMissions(config);
  const badges = new Map<MissionKey, number>(keys.map((key) => [key, 0]));
  let totalPoints = 0;
  for (const weekAttempts of byWeek.values()) {
    const summary = weekSummary(weekAttempts, config);
    totalPoints += summary.points;
    for (const mission of summary.missions) if (mission.done) badges.set(mission.key, (badges.get(mission.key) ?? 0) + 1);
  }
  const thisWeek = weekSummary(byWeek.get(thaiWeekStart(now).getTime()) ?? [], config);
  return { weekPoints: thisWeek.points, missions: thisWeek.missions, totalPoints, rank: rankFor(totalPoints, config), badges: keys.map((key) => ({ key, count: badges.get(key) ?? 0 })) };
}

/** ชื่อในตารางอันดับ: ชื่อ + อักษรแรกของนามสกุล เช่น "สมชาย ก." (ข้ามสระหน้าอย่าง เ แ โ ใ ไ) */
export function shortName(fullName: string) {
  const [first, ...rest] = fullName.trim().split(/\s+/);
  const last = rest.join("");
  const initial = [...last].find((char) => !"เแโใไ".includes(char));
  return initial ? `${first} ${initial.toUpperCase()}.` : first;
}
