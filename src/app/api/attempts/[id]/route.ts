import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { denyUnlessAttemptOwner } from "@/lib/attempt-access";
import { attemptTitle, loadAttemptQuestions } from "@/lib/attempt-questions";
import { AWAY_LIMIT_MINUTES, enforceExamRules, touchAttempt } from "@/lib/attempt-submit";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const attemptId = Number(id);

    if (Number.isNaN(attemptId)) {
      return NextResponse.json(
        { message: "attemptId ไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const denied = await denyUnlessAttemptOwner(attemptId);
    if (denied) return denied;

    // สอบจริง: ถ้าหมดเวลาหรือออกจากหน้าสอบนานเกินกำหนด จะถูกส่งอัตโนมัติก่อนโหลด
    await enforceExamRules(attemptId);

    const attempt = await prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: {
        exam: { select: { id: true, title: true, description: true, duration: true } },
        subject: { select: { name: true } },
        answers: true,
      },
    });

    if (!attempt) {
      return NextResponse.json(
        { message: "ไม่พบ Attempt" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ...attempt,
      awayLimitMinutes: AWAY_LIMIT_MINUTES,
      exam: {
        ...attempt.exam,
        ...attemptTitle(attempt),
        questions: await loadAttemptQuestions(attempt),
      },
    });
  } catch (error) {
    console.error("GET /api/attempts/:id error:", error);

    return NextResponse.json(
      { message: "ไม่สามารถโหลดข้อมูลการทำข้อสอบได้" },
      { status: 500 }
    );
  }
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const attemptId = Number(id);

    if (Number.isNaN(attemptId)) {
      return NextResponse.json(
        { message: "attemptId ไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const denied = await denyUnlessAttemptOwner(attemptId);
    if (denied) return denied;

    const body = await request.json();

    const questionId = Number(body.questionId);
    const choiceId = Number(body.choiceId);

    if (!questionId || !choiceId) {
      return NextResponse.json(
        {
          message: "questionId และ choiceId จำเป็นต้องระบุ",
        },
        { status: 400 }
      );
    }

    // ตรวจว่า Attempt มีอยู่จริง
    const attempt = await prisma.examAttempt.findUnique({
      where: {
        id: attemptId,
      },
    });

    if (!attempt) {
      return NextResponse.json(
        { message: "ไม่พบ Attempt" },
        { status: 404 }
      );
    }

    if (attempt.completedAt) {
      return NextResponse.json({ message: "ส่งข้อสอบไปแล้ว" }, { status: 409 });
    }

    const autoSubmitted = await enforceExamRules(attemptId);
    if (autoSubmitted) {
      return NextResponse.json(
        {
          message: autoSubmitted === "AWAY" ? "ระบบส่งข้อสอบแล้วเนื่องจากออกจากหน้าสอบนานเกินกำหนด" : "หมดเวลาทำข้อสอบแล้ว",
          submitReason: autoSubmitted,
        },
        { status: 403 }
      );
    }

    // ตรวจว่าข้อนี้อยู่ในข้อสอบของ Attempt จริง
    const belongsToAttempt = attempt.questionIds.length > 0
      ? attempt.questionIds.includes(questionId)
      : (await prisma.examQuestion.findUnique({
          where: { examId_questionId: { examId: attempt.examId, questionId } },
        })) !== null;

    if (!belongsToAttempt) {
      return NextResponse.json(
        {
          message: "คำถามนี้ไม่ได้อยู่ในข้อสอบ",
        },
        { status: 400 }
      );
    }

    // ตรวจว่า Choice เป็นของ Question นี้จริง
    const choice = await prisma.choice.findFirst({
      where: {
        id: choiceId,
        questionId,
      },
    });

    if (!choice) {
      return NextResponse.json(
        {
          message: "ตัวเลือกนี้ไม่ตรงกับคำถาม",
        },
        { status: 400 }
      );
    }

    // บันทึกคำตอบ
    const answer = await prisma.answer.upsert({
      where: {
        attemptId_questionId: {
          attemptId,
          questionId,
        },
      },
      update: {
        choiceId,
        answeredAt: new Date(),
      },
      create: {
        attemptId,
        questionId,
        choiceId,
      },
    });

    await touchAttempt(attemptId);
    return NextResponse.json(answer, { status: 201 });
  } catch (error) {
    console.error("POST /api/attempts/:id error:", error);

    return NextResponse.json(
      {
        message: "ไม่สามารถบันทึกคำตอบได้",
      },
      { status: 500 }
    );
  }
}

/**
 * ทิ้งการทำข้อสอบที่ยังไม่ส่ง (ลบ attempt และคำตอบ ไม่บันทึกประวัติ)
 * ใช้ทั้งออกจากสอบจริงกลางคัน และทิ้งการฝึกซ้อม ส่งแล้วลบไม่ได้
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const attemptId = Number(id);
    if (Number.isNaN(attemptId)) {
      return NextResponse.json({ message: "attemptId ไม่ถูกต้อง" }, { status: 400 });
    }

    const denied = await denyUnlessAttemptOwner(attemptId);
    if (denied) return denied;

    // ถ้าเลยกำหนดไปแล้ว (หมดเวลา/ออกนานเกิน) ถือว่าถูกส่งแล้ว ลบไม่ได้
    await enforceExamRules(attemptId);

    // รอบที่ยังไม่ส่งลบจริง (คำตอบถูกลบตามด้วย cascade) ไม่ใช้ soft delete
    const deleted = await prisma.examAttempt.deleteMany({
      where: { id: attemptId, completedAt: null },
    });
    if (deleted.count === 0) {
      return NextResponse.json(
        { message: "ยกเลิกได้เฉพาะข้อสอบที่ยังไม่ได้ส่ง" },
        { status: 409 }
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/attempts/:id error:", error);
    return NextResponse.json({ message: "ไม่สามารถยกเลิกการสอบได้" }, { status: 500 });
  }
}
