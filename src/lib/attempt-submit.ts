import type { SubmitReason } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { isAttemptTimeUp, loadAttemptQuestions } from "@/lib/attempt-questions";

/** สอบจริง: ออกจากหน้าสอบนานเกินกี่นาทีจึงส่งข้อสอบให้อัตโนมัติ */
export const AWAY_LIMIT_MINUTES = 10;

/**
 * ตรวจคำตอบ คิดคะแนน และปิด attempt (ส่งข้อสอบ)
 * ถ้าส่งไปแล้วจะคืนผลเดิมโดยไม่คิดซ้ำ
 */
export async function submitAttempt(attemptId: number, reason: SubmitReason) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: { answers: true },
  });
  if (!attempt) return null;

  if (attempt.completedAt) {
    return { attempt, alreadySubmitted: true, totalQuestions: 0, correctAnswers: 0 };
  }

  const attemptQuestions = await loadAttemptQuestions(attempt);
  const questionIds = attemptQuestions.map((examQuestion) => examQuestion.questionId);
  const correctChoiceIds = new Set(
    (
      await prisma.choice.findMany({
        where: { questionId: { in: questionIds }, isCorrect: true },
        select: { id: true },
      })
    ).map((choice) => choice.id)
  );

  // นับเฉพาะคำตอบของข้อที่อยู่ในชุดของ attempt นี้
  const attemptQuestionIds = new Set(questionIds);
  const answerResults = attempt.answers
    .filter((answer) => attemptQuestionIds.has(answer.questionId))
    .map((answer) => ({
      answerId: answer.id,
      isCorrect: answer.choiceId !== null && correctChoiceIds.has(answer.choiceId),
    }));
  const correctAnswers = answerResults.filter((result) => result.isCorrect).length;
  const totalQuestions = attemptQuestions.length;
  const score = totalQuestions > 0 ? Number(((correctAnswers / totalQuestions) * 100).toFixed(2)) : 0;

  const updated = await prisma.$transaction(async (tx) => {
    for (const answerResult of answerResults) {
      await tx.answer.update({
        where: { id: answerResult.answerId },
        data: { isCorrect: answerResult.isCorrect },
      });
    }
    // where มี completedAt: null กันการส่งซ้อนกันสองครั้ง (เช่น heartbeat กับปุ่มส่งพร้อมกัน)
    const closed = await tx.examAttempt.updateMany({
      where: { id: attemptId, completedAt: null },
      data: { score, completedAt: new Date(), submitReason: reason },
    });
    return closed.count > 0;
  });

  const finalAttempt = await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } });
  return { attempt: { ...attempt, ...finalAttempt }, alreadySubmitted: !updated, totalQuestions, correctAnswers };
}

/** สาเหตุที่สอบจริงต้องถูกส่งอัตโนมัติ (ถ้ามี) */
function autoSubmitReason(
  attempt: { mode: "PRACTICE" | "EXAM"; startedAt: Date; lastSeenAt: Date; completedAt: Date | null },
  durationMinutes: number | null
): SubmitReason | null {
  if (attempt.mode !== "EXAM" || attempt.completedAt) return null;

  const awayDeadline = attempt.lastSeenAt.getTime() + AWAY_LIMIT_MINUTES * 60 * 1000;
  const away = Date.now() > awayDeadline;
  const timeUp = isAttemptTimeUp(attempt, durationMinutes);
  if (!away && !timeUp) return null;
  if (away && !timeUp) return "AWAY";
  if (timeUp && !away) return "TIME_UP";

  // เกิดทั้งสองอย่าง: ใช้เหตุที่เกิดก่อน
  const timeDeadline = attempt.startedAt.getTime() + (durationMinutes ?? 0) * 60 * 1000;
  return awayDeadline < timeDeadline ? "AWAY" : "TIME_UP";
}

/**
 * บังคับกฎของสอบจริง: หมดเวลา หรือออกจากหน้าสอบนานเกิน AWAY_LIMIT_MINUTES → ส่งข้อสอบให้อัตโนมัติ
 * คืนสาเหตุเมื่อเพิ่งส่งอัตโนมัติ หรือ null ถ้ายังทำต่อได้
 */
export async function enforceExamRules(attemptId: number): Promise<SubmitReason | null> {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    select: {
      mode: true,
      startedAt: true,
      lastSeenAt: true,
      completedAt: true,
      exam: { select: { duration: true } },
    },
  });
  if (!attempt) return null;

  const reason = autoSubmitReason(attempt, attempt.exam.duration);
  if (!reason) return null;

  await submitAttempt(attemptId, reason);
  return reason;
}

/** บันทึกว่าผู้สอบยังอยู่ในหน้าสอบ */
export async function touchAttempt(attemptId: number) {
  await prisma.examAttempt.updateMany({
    where: { id: attemptId, completedAt: null },
    data: { lastSeenAt: new Date() },
  });
}
