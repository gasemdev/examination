import { NextResponse } from "next/server";
import { denyUnlessAttemptOwner } from "@/lib/attempt-access";
import { enforceExamRules, submitAttempt } from "@/lib/attempt-submit";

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

    // ถ้าเข้าเงื่อนไขส่งอัตโนมัติอยู่แล้ว (หมดเวลา/ออกนานเกิน) ให้บันทึกสาเหตุนั้นแทนการกดส่งเอง
    await enforceExamRules(attemptId);
    const submitted = await submitAttempt(attemptId, "MANUAL");

    if (!submitted) {
      return NextResponse.json(
        { message: "ไม่พบ Attempt" },
        { status: 404 }
      );
    }

    const { attempt, alreadySubmitted } = submitted;
    return NextResponse.json({
      attemptId: attempt.id,
      score: attempt.score,
      completedAt: attempt.completedAt,
      submitReason: attempt.submitReason,
      alreadySubmitted,
    });
  } catch (error) {
    console.error("POST /api/attempts/:id/submit error:", error);

    return NextResponse.json(
      {
        message: "ไม่สามารถส่งข้อสอบได้",
      },
      { status: 500 }
    );
  }
}
