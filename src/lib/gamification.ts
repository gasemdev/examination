import { thaiDayKey, thaiDayStart } from "@/lib/activity";

/**
 * แต้ม ภารกิจ เหรียญตรา และยศของนักเรียน คำนวณจากผลสอบที่ส่งแล้วทั้งหมด (ไม่เก็บแยกในฐานข้อมูล)
 * - แต้ม: ตอบถูกข้อละ 1 แต้ม + โบนัสรอบที่ทำคะแนนดี + โบนัสภารกิจประจำสัปดาห์
 * - อันดับ: แต้มของสัปดาห์นี้ (จันทร์–อาทิตย์ เวลาไทย) เริ่มนับใหม่ทุกสัปดาห์
 * - ยศ: จากแต้มสะสมทุกสัปดาห์รวมกัน (ไม่ลดลง)
 * - เหรียญตรา: ทำภารกิจสำเร็จในสัปดาห์ใดได้ 1 เหรียญ (นับจำนวนครั้งที่ได้)
 */

const PASS_PERCENT = 60;
const EXCELLENT_PERCENT = 80;
/** รอบที่สั้นกว่านี้ไม่ได้โบนัสคะแนนดี (กันกดทำ 1–2 ข้อเพื่อเก็บโบนัส) */
const MIN_BONUS_QUESTIONS = 10;
const PASS_BONUS = 20;
const EXCELLENT_BONUS = 30;

export type ScoredAttempt = {
  score: number;
  /** EXAM = สอบจริงจับเวลา */
  mode: "EXAM" | "PRACTICE";
  isDaily: boolean;
  completedAt: Date;
  totalQuestions: number;
  correctAnswers: number;
};

export const MISSION_KEYS = ["pass", "excellent", "examPass", "daily", "correct"] as const;
export type MissionKey = (typeof MISSION_KEYS)[number];

type MissionRule = { bonus: number; target: number; progress: (attempts: ScoredAttempt[]) => number };

const counted = (attempt: ScoredAttempt) => attempt.totalQuestions >= MIN_BONUS_QUESTIONS;
const bestScore = (attempts: ScoredAttempt[]) => Math.max(0, ...attempts.map((attempt) => Math.round(attempt.score)));

/** ภารกิจประจำสัปดาห์: target คือเป้า progress ของสัปดาห์นั้น ทำถึงเป้าได้โบนัสและเหรียญ */
export const MISSIONS: Record<MissionKey, MissionRule> = {
  // ส่งข้อสอบ (10 ข้อขึ้นไป) ได้ 60% ขึ้นไป
  pass: { bonus: 30, target: PASS_PERCENT, progress: (attempts) => bestScore(attempts.filter(counted)) },
  // ส่งข้อสอบ (10 ข้อขึ้นไป) ได้ 80% ขึ้นไป
  excellent: { bonus: 50, target: EXCELLENT_PERCENT, progress: (attempts) => bestScore(attempts.filter(counted)) },
  // สอบจริง (จับเวลา ไม่ใช่โจทย์ประจำวัน) ผ่านเกณฑ์ 60%
  examPass: { bonus: 100, target: PASS_PERCENT, progress: (attempts) => bestScore(attempts.filter((attempt) => attempt.mode === "EXAM" && !attempt.isDaily && counted(attempt))) },
  // ทำโจทย์ประจำวัน 5 วันในสัปดาห์
  daily: { bonus: 50, target: 5, progress: (attempts) => new Set(attempts.filter((attempt) => attempt.isDaily).map((attempt) => thaiDayKey(attempt.completedAt))).size },
  // ตอบถูกรวม 100 ข้อในสัปดาห์
  correct: { bonus: 50, target: 100, progress: (attempts) => attempts.reduce((sum, attempt) => sum + attempt.correctAnswers, 0) },
};

/** ยศตามแต้มสะสม (key ใช้หาชื่อยศใน dictionary: activity.ranks.<key>) */
export const RANKS = [
  { key: "cadet", minPoints: 0 },
  { key: "lanceCorporal", minPoints: 200 },
  { key: "corporal", minPoints: 500 },
  { key: "sergeant", minPoints: 1000 },
  { key: "seniorSergeant", minPoints: 2000 },
  { key: "sergeantMajor", minPoints: 3500 },
  { key: "subLieutenant", minPoints: 5500 },
  { key: "lieutenant", minPoints: 8000 },
  { key: "captain", minPoints: 11000 },
  { key: "major", minPoints: 15000 },
] as const;
export type RankKey = (typeof RANKS)[number]["key"];

export function rankFor(totalPoints: number) {
  const index = RANKS.findLastIndex((rank) => totalPoints >= rank.minPoints);
  const next = RANKS[index + 1] ?? null;
  return { key: RANKS[index].key as RankKey, level: index + 1, nextKey: (next?.key ?? null) as RankKey | null, nextPoints: next?.minPoints ?? null, currentPoints: RANKS[index].minPoints };
}

/** แต้มของรอบเดียว: ตอบถูกข้อละ 1 + โบนัสผ่านเกณฑ์ / คะแนนดีเยี่ยม */
export function attemptPoints(attempt: ScoredAttempt) {
  let points = attempt.correctAnswers;
  if (counted(attempt) && attempt.score >= PASS_PERCENT) points += PASS_BONUS;
  if (counted(attempt) && attempt.score >= EXCELLENT_PERCENT) points += EXCELLENT_BONUS;
  return points;
}

/** จุดเริ่มสัปดาห์ (วันจันทร์ 00:00 เวลาไทย) ที่ date อยู่ */
export function thaiWeekStart(date: Date) {
  const thai = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const daysSinceMonday = (thai.getUTCDay() + 6) % 7;
  return thaiDayStart(thaiDayKey(new Date(date.getTime() - daysSinceMonday * 24 * 60 * 60 * 1000)));
}

/** แต้มและภารกิจของสัปดาห์เดียว (attempts = รอบที่ส่งในสัปดาห์นั้น) */
export function weekSummary(attempts: ScoredAttempt[]) {
  const missions = MISSION_KEYS.map((key) => {
    const rule = MISSIONS[key];
    const progress = rule.progress(attempts);
    return { key, target: rule.target, bonus: rule.bonus, progress: Math.min(progress, rule.target), done: progress >= rule.target };
  });
  const points = attempts.reduce((sum, attempt) => sum + attemptPoints(attempt), 0) + missions.reduce((sum, mission) => sum + (mission.done ? mission.bonus : 0), 0);
  return { points, missions };
}

/** สรุปทั้งหมดของนักเรียน 1 คน: แต้มสัปดาห์นี้ ภารกิจสัปดาห์นี้ แต้มสะสม ยศ และเหรียญที่ได้ */
export function playerSummary(attempts: ScoredAttempt[], now = new Date()) {
  const byWeek = new Map<number, ScoredAttempt[]>();
  for (const attempt of attempts) {
    const week = thaiWeekStart(attempt.completedAt).getTime();
    byWeek.set(week, [...(byWeek.get(week) ?? []), attempt]);
  }
  const badges = new Map<MissionKey, number>(MISSION_KEYS.map((key) => [key, 0]));
  let totalPoints = 0;
  for (const weekAttempts of byWeek.values()) {
    const summary = weekSummary(weekAttempts);
    totalPoints += summary.points;
    for (const mission of summary.missions) if (mission.done) badges.set(mission.key, (badges.get(mission.key) ?? 0) + 1);
  }
  const thisWeek = weekSummary(byWeek.get(thaiWeekStart(now).getTime()) ?? []);
  return { weekPoints: thisWeek.points, missions: thisWeek.missions, totalPoints, rank: rankFor(totalPoints), badges: MISSION_KEYS.map((key) => ({ key, count: badges.get(key) ?? 0 })) };
}

/** ชื่อในตารางอันดับ: ชื่อ + อักษรแรกของนามสกุล เช่น "สมชาย ก." (ข้ามสระหน้าอย่าง เ แ โ ใ ไ) */
export function shortName(fullName: string) {
  const [first, ...rest] = fullName.trim().split(/\s+/);
  const last = rest.join("");
  const initial = [...last].find((char) => !"เแโใไ".includes(char));
  return initial ? `${first} ${initial.toUpperCase()}.` : first;
}
