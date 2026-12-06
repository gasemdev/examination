import type { Prisma } from "@prisma/client";
import { z } from "zod";

import { REAL_USER } from "@/lib/demo";
import { DEFAULT_GAMIFICATION, MISSION_KEYS, PERCENT_MISSIONS, RANK_KEYS, type GamificationConfig, type MissionKey, type ScoredAttempt } from "@/lib/gamification";
import { prisma } from "@/lib/prisma";

/** นักเรียนที่ติดอันดับได้: นักเรียนจริงที่อนุมัติแล้ว ไม่ถูกลบ ไม่ใช่บัญชีทดลอง */
export const RANKED_STUDENT = { role: "STUDENT", deletedAt: null, approvedAt: { not: null }, ...REAL_USER } satisfies Prisma.UserWhereInput;

/** ข้อมูลของรอบสอบที่ต้องใช้คิดแต้ม */
export const scoredAttemptSelect = {
  userId: true, score: true, mode: true, isDaily: true, completedAt: true, questionIds: true,
  exam: { select: { _count: { select: { questions: true } } } },
  _count: { select: { answers: { where: { isCorrect: true } } } },
} satisfies Prisma.ExamAttemptSelect;

type AttemptRow = Prisma.ExamAttemptGetPayload<{ select: typeof scoredAttemptSelect }>;

export function toScored(attempt: AttemptRow): ScoredAttempt {
  return {
    score: attempt.score ?? 0,
    mode: attempt.mode,
    isDaily: attempt.isDaily,
    completedAt: attempt.completedAt!,
    totalQuestions: attempt.questionIds.length || attempt.exam._count.questions,
    correctAnswers: attempt._count.answers,
  };
}

/** รวมรอบสอบตามผู้ใช้ */
export function groupByUser(attempts: AttemptRow[]) {
  const byUser = new Map<number, ScoredAttempt[]>();
  for (const attempt of attempts) byUser.set(attempt.userId, [...(byUser.get(attempt.userId) ?? []), toScored(attempt)]);
  return byUser;
}

/** อันดับแบบแต้มเท่ากันได้อันดับเดียวกัน (1, 2, 2, 4) rows ต้องเรียงแต้มมากไปน้อยแล้ว */
export function withPositions<T extends { points: number }>(rows: T[]) {
  return rows.map((row) => ({ ...row, position: rows.findIndex((other) => other.points === row.points) + 1 }));
}

const GAMIFICATION_KEY = "gamification";
const missionSchema = z.object({ enabled: z.boolean(), bonus: z.number().int().min(0).max(10000), target: z.number().int().min(1).max(10000), rounds: z.number().int().min(1).max(50).optional() });

/** รูปแบบค่าตั้งแต้ม/ภารกิจ/ยศ ที่แอดมินส่งมา (ตรวจทั้งชุด) */
export const gamificationSchema = z.object({
  minQuestions: z.number().int().min(1).max(500),
  passPercent: z.number().int().min(1).max(100),
  passBonus: z.number().int().min(0).max(10000),
  excellentPercent: z.number().int().min(1).max(100),
  excellentBonus: z.number().int().min(0).max(10000),
  missions: z.object(Object.fromEntries(MISSION_KEYS.map((key) => [key, missionSchema])) as Record<MissionKey, typeof missionSchema>),
  rankPoints: z.array(z.number().int().min(0).max(10_000_000)).length(RANK_KEYS.length),
}).superRefine((value, context) => {
  if (value.excellentPercent <= value.passPercent) context.addIssue({ code: "custom", path: ["excellentPercent"], message: "เกณฑ์คะแนนดีเยี่ยมต้องมากกว่าเกณฑ์ผ่าน" });
  if (value.rankPoints[0] !== 0) context.addIssue({ code: "custom", path: ["rankPoints", 0], message: "ยศแรกต้องเริ่มที่ 0 แต้ม" });
  if (value.rankPoints.some((points, index) => index > 0 && points <= value.rankPoints[index - 1])) context.addIssue({ code: "custom", path: ["rankPoints"], message: "แต้มของยศต้องเพิ่มขึ้นตามลำดับ" });
  for (const key of PERCENT_MISSIONS) if (value.missions[key].target > 100) context.addIssue({ code: "custom", path: ["missions", key, "target"], message: "เป้าคะแนนต้องไม่เกิน 100%" });
  if (value.missions.daily.target > 7) context.addIssue({ code: "custom", path: ["missions", "daily", "target"], message: "ภารกิจรายวันตั้งได้ไม่เกิน 7 วัน" });
});

/** ค่าตั้งแต้ม/ภารกิจ/ยศ ปัจจุบัน (ค่าที่เก็บไว้เสียหรือไม่ครบ ใช้ค่าเริ่มต้น) */
export async function getGamificationConfig(): Promise<GamificationConfig> {
  const setting = await prisma.appSetting.findUnique({ where: { key: GAMIFICATION_KEY } });
  if (!setting) return DEFAULT_GAMIFICATION;
  try {
    // ค่าที่บันทึกไว้ก่อนมีภารกิจใหม่จะไม่มี key นั้น เติมค่าเริ่มต้นก่อนตรวจ (ไม่งั้นทั้งชุดกลับเป็นค่าเริ่มต้น)
    const stored = JSON.parse(setting.value) as Partial<GamificationConfig>;
    const merged = { ...DEFAULT_GAMIFICATION, ...stored, missions: { ...DEFAULT_GAMIFICATION.missions, ...stored.missions } };
    const parsed = gamificationSchema.safeParse(merged);
    return parsed.success ? parsed.data : DEFAULT_GAMIFICATION;
  } catch {
    return DEFAULT_GAMIFICATION;
  }
}

export async function setGamificationConfig(config: GamificationConfig) {
  const value = JSON.stringify(config);
  await prisma.appSetting.upsert({ where: { key: GAMIFICATION_KEY }, create: { key: GAMIFICATION_KEY, value }, update: { value } });
}
