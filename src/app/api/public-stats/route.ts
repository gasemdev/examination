import { NextResponse } from "next/server";

import { EXAM_BLUEPRINT, EXAM_BLUEPRINT_TOTAL } from "@/lib/exam-blueprint";
import { prisma } from "@/lib/prisma";
import { getExamSchedule } from "@/lib/activity";

/**
 * ตัวเลขรวมของระบบสำหรับหน้า login (ไม่ต้องล็อกอิน)
 * เป็นยอดรวมเท่านั้น ไม่มีข้อมูลรายบุคคล
 */
export async function GET() {
  try {
    const [users, examSets, subjects, completedRounds, submittedAnswers, reference, examSchedule] = await Promise.all([
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.exam.count({ where: { deletedAt: null, questions: { some: { question: { deletedAt: null } } } } }),
      prisma.subject.count({ where: { deletedAt: null, questions: { some: { isActive: true, deletedAt: null, exams: { some: { exam: { deletedAt: null } } } } } } }),
      prisma.examAttempt.count({ where: { completedAt: { not: null } } }),
      prisma.answer.count({ where: { attempt: { completedAt: { not: null } } } }),
      prisma.exam.findFirst({ where: { deletedAt: null, questions: { some: {} } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { duration: true } }),
      getExamSchedule(),
    ]);

    return NextResponse.json(
      {
        users,
        examSets,
        subjects,
        completedRounds,
        submittedAnswers,
        // โครงสร้างข้อสอบจริง: จำนวนข้อ จำนวนวิชา และเวลาสอบ (นาที)
        questionsPerSet: EXAM_BLUEPRINT_TOTAL,
        subjectsPerSet: EXAM_BLUEPRINT.length,
        examMinutes: reference?.duration ?? 180,
        // วันสอบจริงของแต่ละสาย (แอดมินตั้งได้)
        examSchedule,
      },
      { headers: { "Cache-Control": "public, max-age=60" } }
    );
  } catch (error) {
    console.error("GET /api/public-stats error:", error);
    return NextResponse.json({ message: "ไม่สามารถโหลดสถิติได้" }, { status: 500 });
  }
}
