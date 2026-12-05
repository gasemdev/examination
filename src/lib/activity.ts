import { prisma } from "@/lib/prisma";
import { EXAM_SCHEDULE, EXAM_SCHEDULE_TRACKS, type ExamSchedule } from "@/config/exam-schedule";

/**
 * กิจกรรมการทำข้อสอบ: ใช้ร่วมกันระหว่างหน้านักเรียน (dashboard) และหน้าแอดมิน
 * วันนับตามเวลาประเทศไทย (UTC+7)
 */

export const DEFAULT_WEEKLY_GOAL = 5;
export const MAX_WEEKLY_GOAL = 100;
const WEEKLY_GOAL_KEY = "weeklyGoal";
const DAY_MS = 24 * 60 * 60 * 1000;

/** เป้าหมายจำนวนรอบที่ส่งต่อสัปดาห์ (แอดมินตั้งได้ ใช้กับนักเรียนทุกคน) */
export async function getWeeklyGoal() {
  const setting = await prisma.appSetting.findUnique({ where: { key: WEEKLY_GOAL_KEY } });
  const value = Number(setting?.value);
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_WEEKLY_GOAL;
}

export async function setWeeklyGoal(goal: number) {
  await prisma.appSetting.upsert({
    where: { key: WEEKLY_GOAL_KEY },
    create: { key: WEEKLY_GOAL_KEY, value: String(goal) },
    update: { value: String(goal) },
  });
}

const examScheduleKey = (track: string) => `examSchedule.${track}`;

/** วันสอบจริงของแต่ละสาย (ISO เวลาไทย) ที่แอดมินตั้ง ไม่ได้ตั้งใช้ค่าใน config/exam-schedule.ts */
export async function getExamSchedule(): Promise<ExamSchedule> {
  const settings = await prisma.appSetting.findMany({ where: { key: { in: EXAM_SCHEDULE_TRACKS.map(examScheduleKey) } } });
  const stored = new Map(settings.map((setting) => [setting.key, setting.value]));
  return Object.fromEntries(EXAM_SCHEDULE_TRACKS.map((track) => {
    const value = stored.get(examScheduleKey(track));
    return [track, value && !Number.isNaN(Date.parse(value)) ? value : EXAM_SCHEDULE[track]];
  })) as ExamSchedule;
}

export async function setExamSchedule(schedule: Partial<ExamSchedule>) {
  await prisma.$transaction(Object.entries(schedule).map(([track, value]) => prisma.appSetting.upsert({
    where: { key: examScheduleKey(track) },
    create: { key: examScheduleKey(track), value: value! },
    update: { value: value! },
  })));
}

/** วันตามเวลาประเทศไทย (YYYY-MM-DD) */
export const thaiDayKey = (date: Date) => new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** จุดเริ่มของวันที่ (YYYY-MM-DD ตามเวลาไทย) เป็นเวลา UTC สำหรับกรองข้อมูล */
export const thaiDayStart = (day: string) => new Date(`${day}T00:00:00+07:00`);

/** จำนวนรอบที่ส่งในแต่ละวัน 7 วันล่าสุด (เก่า → ใหม่) */
export function last7Days(completedAt: Date[]) {
  const countByDay = new Map<string, number>();
  for (const date of completedAt) countByDay.set(thaiDayKey(date), (countByDay.get(thaiDayKey(date)) ?? 0) + 1);
  return Array.from({ length: 7 }, (_, index) => {
    const date = thaiDayKey(new Date(Date.now() - (6 - index) * DAY_MS));
    return { date, count: countByDay.get(date) ?? 0 };
  });
}

/** ความคืบหน้าเป้าหมายประจำสัปดาห์: นับรอบที่ส่งใน 7 วันที่ผ่านมา */
export function weeklyProgress(completedAt: Date[], goal: number) {
  const weekAgo = Date.now() - 7 * DAY_MS;
  const completedThisWeek = completedAt.filter((date) => date.getTime() >= weekAgo).length;
  return { completedThisWeek, weeklyGoal: goal, weeklyProgress: Math.min(Math.round((completedThisWeek / goal) * 100), 100) };
}
