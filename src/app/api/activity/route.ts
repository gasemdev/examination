import { NextResponse, type NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";

import { getSessionUser } from "@/lib/auth";
import { REAL_USER } from "@/lib/demo";
import { localizedName } from "@/lib/display-name";
import { playerSummary, shortName, thaiWeekStart, weekSummary, type ScoredAttempt } from "@/lib/gamification";
import { prisma } from "@/lib/prisma";

/** จำนวนอันดับที่แสดง (นักเรียนทุกคนเห็น 7 อันดับแรกเหมือนกัน) */
const LEADERBOARD_SIZE = 7;

const attemptSelect = {
  userId: true, score: true, mode: true, isDaily: true, completedAt: true, questionIds: true,
  exam: { select: { _count: { select: { questions: true } } } },
  _count: { select: { answers: { where: { isCorrect: true } } } },
} satisfies Prisma.ExamAttemptSelect;

function toScored(attempt: Prisma.ExamAttemptGetPayload<{ select: typeof attemptSelect }>): ScoredAttempt {
  return {
    score: attempt.score ?? 0,
    mode: attempt.mode,
    isDaily: attempt.isDaily,
    completedAt: attempt.completedAt!,
    totalQuestions: attempt.questionIds.length || attempt.exam._count.questions,
    correctAnswers: attempt._count.answers,
  };
}

function groupByUser(attempts: Prisma.ExamAttemptGetPayload<{ select: typeof attemptSelect }>[]) {
  const byUser = new Map<number, ScoredAttempt[]>();
  for (const attempt of attempts) byUser.set(attempt.userId, [...(byUser.get(attempt.userId) ?? []), toScored(attempt)]);
  return byUser;
}

/**
 * GET /api/activity?locale=th: ตารางอันดับแต้มสัปดาห์นี้ ภารกิจ เหรียญตรา และยศของผู้ใช้
 * อันดับนับเฉพาะนักเรียนจริงที่อนุมัติแล้ว (ไม่นับบัญชีทดลอง) ชื่อคนอื่นแสดงแค่ชื่อ + อักษรแรกนามสกุล
 */
export async function GET(request: NextRequest) {
  const current = await getSessionUser();
  if (!current) return NextResponse.json({ message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  const locale = request.nextUrl.searchParams.get("locale") === "en" ? "en" : "th";
  const me = current.user;

  try {
    const now = new Date();
    const weekStart = thaiWeekStart(now);
    const rankedStudent: Prisma.UserWhereInput = { role: "STUDENT", deletedAt: null, approvedAt: { not: null }, ...REAL_USER };

    // แต้มสัปดาห์นี้ของทุกคนที่ส่งข้อสอบในสัปดาห์นี้
    const weekAttempts = await prisma.examAttempt.findMany({ where: { completedAt: { gte: weekStart }, user: rankedStudent }, select: attemptSelect });
    const standings = [...groupByUser(weekAttempts)]
      .map(([userId, attempts]) => ({ userId, points: weekSummary(attempts).points }))
      .sort((a, b) => b.points - a.points || a.userId - b.userId);
    // แต้มเท่ากันได้อันดับเดียวกัน (1, 2, 2, 4)
    const positioned = standings.map((row, index) => ({ ...row, position: standings.findIndex((other) => other.points === row.points) + 1, index }));
    const top = positioned.slice(0, LEADERBOARD_SIZE);
    // บอกอันดับของตัวเองเฉพาะเมื่ออยู่ในตาราง (ไม่บอกอันดับนอกตาราง/จำนวนผู้เข้าร่วม)
    const myTopPosition = top.find((row) => row.userId === me.id)?.position ?? null;

    // ยศต้องใช้แต้มสะสมทั้งหมด: ดึงประวัติของคนในตาราง + ตัวเอง
    const ids = [...new Set([...top.map((row) => row.userId), me.id])];
    const [allAttempts, users] = await Promise.all([
      prisma.examAttempt.findMany({ where: { userId: { in: ids }, completedAt: { not: null } }, select: attemptSelect }),
      prisma.user.findMany({ where: { id: { in: top.map((row) => row.userId) } }, select: { id: true, name: true, nameEn: true, email: true } }),
    ]);
    const history = groupByUser(allAttempts);
    const summaries = new Map(ids.map((id) => [id, playerSummary(history.get(id) ?? [], now)]));
    const names = new Map(users.map((user) => [user.id, shortName(localizedName(user, locale) ?? user.email.split("@")[0])]));
    const mine = summaries.get(me.id)!;

    return NextResponse.json({
      weekStart: weekStart.toISOString(),
      weekEnd: new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1).toISOString(),
      leaderboard: top.map((row) => ({
        position: row.position,
        name: names.get(row.userId) ?? "—",
        points: row.points,
        rank: summaries.get(row.userId)!.rank.key,
        isMe: row.userId === me.id,
      })),
      me: {
        /** อันดับในตาราง null = ไม่ติดอันดับที่แสดง (หรือเป็นบัญชีทดลอง) */
        position: myTopPosition,
        weekPoints: mine.weekPoints,
        totalPoints: mine.totalPoints,
        rank: mine.rank,
        missions: mine.missions,
        badges: mine.badges,
      },
    });
  } catch (error) {
    console.error("GET /api/activity error:", error);
    return NextResponse.json({ message: "ไม่สามารถโหลดกิจกรรมได้" }, { status: 500 });
  }
}
