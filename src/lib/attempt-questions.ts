import { randomInt } from "node:crypto";

import { prisma } from "@/lib/prisma";

export type PracticeOrder = "random" | "subject";

/**
 * คืนข้อสอบของ attempt ตามลำดับที่แสดง (order เริ่ม 1)
 * - มี questionIds (ฝึกซ้อม/สอบจริง/ฝึกรายวิชา): ดึงตาม id จากชุดใดก็ได้
 * - ไม่มี (attempt แบบเดิม): ใช้ข้อสอบทั้งชุดของ examId
 * withAnswerKey = true จะรวม isCorrect และคำอธิบาย (ใช้หลังส่งข้อสอบเท่านั้น)
 */
export async function loadAttemptQuestions(
  attempt: { examId: number; questionIds: number[] },
  { withAnswerKey = false }: { withAnswerKey?: boolean } = {}
) {
  const select = {
    id: true,
    question: true,
    explanation: withAnswerKey,
    choices: { select: { id: true, text: true, isCorrect: withAnswerKey }, orderBy: { id: "asc" as const } },
    subject: { select: { id: true, name: true } },
  };

  if (attempt.questionIds.length > 0) {
    const rows = await prisma.question.findMany({ where: { id: { in: attempt.questionIds } }, select });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return attempt.questionIds
      .map((id) => byId.get(id))
      .filter((question) => question !== undefined)
      .map((question, index) => ({ order: index + 1, questionId: question.id, question }));
  }

  return prisma.examQuestion.findMany({
    where: { examId: attempt.examId },
    orderBy: { order: "asc" },
    select: { order: true, questionId: true, question: { select } },
  });
}

export type AttemptTitleKind = "daily" | "randomExam" | "subject" | null;

/**
 * ข้อมูลชื่อที่แสดงของ attempt — ฝั่ง client แปลตามภาษา (formatAttemptTitle)
 * title = ชื่อชุดข้อสอบ, titleKind = ประเภทที่มีชื่อเฉพาะ, titleSubject = ชื่อวิชา (ฝึกรายวิชา)
 */
export function attemptTitle(attempt: { exam: { title: string }; subject?: { name: string } | null; isDaily?: boolean; isRandomExam?: boolean }) {
  const titleKind: AttemptTitleKind = attempt.isDaily ? "daily" : attempt.isRandomExam ? "randomExam" : attempt.subject ? "subject" : null;
  return { title: attempt.exam.title, titleKind, titleSubject: attempt.subject?.name ?? null };
}

/** เลือกข้อสำหรับโหมดฝึกซ้อม: กรองวิชา เรียงลำดับ แล้วตัดตามจำนวนข้อ */
export function choosePracticeQuestionIds(
  examQuestions: { questionId: number; subjectId: number }[],
  options: { subjectIds: number[]; order: PracticeOrder; count: number | null }
): number[] {
  const pool = options.subjectIds.length
    ? examQuestions.filter((item) => options.subjectIds.includes(item.subjectId))
    : [...examQuestions];

  if (options.order === "random") {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  } else {
    // เรียงตามวิชา โดยคงลำดับวิชาและลำดับข้อตามที่อยู่ในชุดข้อสอบ
    const subjectRank = new Map<number, number>();
    pool.forEach((item) => {
      if (!subjectRank.has(item.subjectId)) subjectRank.set(item.subjectId, subjectRank.size);
    });
    pool.sort((a, b) => subjectRank.get(a.subjectId)! - subjectRank.get(b.subjectId)!);
  }

  const limited = options.count && options.count > 0 ? pool.slice(0, options.count) : pool;
  return limited.map((item) => item.questionId);
}

/** เวลาเผื่อสำหรับคำตอบที่ส่งมาช่วงวินาทีสุดท้าย (เครือข่ายช้า) */
const TIME_LIMIT_GRACE_SECONDS = 30;

/** สอบจริงที่เลยเวลา (Exam.duration นับจาก startedAt) แล้วหรือไม่ — โหมดฝึกซ้อมไม่จับเวลา */
export function isAttemptTimeUp(
  attempt: { mode: "PRACTICE" | "EXAM"; startedAt: Date },
  durationMinutes: number | null
): boolean {
  if (attempt.mode !== "EXAM" || !durationMinutes) return false;
  const deadline = attempt.startedAt.getTime() + (durationMinutes * 60 + TIME_LIMIT_GRACE_SECONDS) * 1000;
  return Date.now() > deadline;
}
