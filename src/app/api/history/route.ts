import { NextResponse } from "next/server";

import { attemptTitle } from "@/lib/attempt-questions";
import { enforceExamRules } from "@/lib/attempt-submit";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** เกณฑ์ผ่าน (ร้อยละ) ใช้ตรงกับหน้าผลสอบ */
const PASS_PERCENT = 60;

/** ประวัติการทำข้อสอบที่ส่งแล้วของผู้ใช้ ล่าสุดก่อน */
export async function GET() {
  try {
    const current = await getSessionUser();
    if (!current) {
      return NextResponse.json({ message: "ไม่ได้เข้าสู่ระบบ" }, { status: 401 });
    }
    const userId = current.user.id;

    // สอบจริงที่ค้างแต่เลยกำหนดแล้ว ให้ปิดก่อนเพื่อให้ขึ้นในประวัติ
    const openExamAttempts = await prisma.examAttempt.findMany({
      where: { userId, mode: "EXAM", completedAt: null },
      select: { id: true },
    });
    for (const openAttempt of openExamAttempts) await enforceExamRules(openAttempt.id);

    const attempts = await prisma.examAttempt.findMany({
      where: { userId, completedAt: { not: null } },
      orderBy: { completedAt: "desc" },
      select: {
        id: true,
        mode: true,
        score: true,
        startedAt: true,
        completedAt: true,
        submitReason: true,
        isDaily: true,
        isRandomExam: true,
        questionIds: true,
        exam: { select: { title: true, _count: { select: { questions: true } } } },
        subject: { select: { name: true } },
        _count: { select: { answers: { where: { isCorrect: true } } } },
      },
    });

    return NextResponse.json({
      passPercent: PASS_PERCENT,
      attempts: attempts.map((attempt) => {
        const totalQuestions = attempt.questionIds.length || attempt.exam._count.questions;
        const score = attempt.score ?? 0;
        return {
          id: attempt.id,
          ...attemptTitle(attempt),
          mode: attempt.mode,
          isSubjectPractice: attempt.subject !== null,
          isDaily: attempt.isDaily,
          correctAnswers: attempt._count.answers,
          totalQuestions,
          score,
          passed: score >= PASS_PERCENT,
          submitReason: attempt.submitReason,
          startedAt: attempt.startedAt,
          completedAt: attempt.completedAt,
          durationSeconds: Math.max(0, Math.round((attempt.completedAt!.getTime() - attempt.startedAt.getTime()) / 1000)),
        };
      }),
    });
  } catch (error) {
    console.error("GET /api/history error:", error);
    return NextResponse.json({ message: "ไม่สามารถโหลดประวัติได้" }, { status: 500 });
  }
}
