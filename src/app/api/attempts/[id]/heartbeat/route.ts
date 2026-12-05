import { NextResponse } from "next/server";

import { denyUnlessAttemptOwner } from "@/lib/attempt-access";
import { enforceExamRules, touchAttempt } from "@/lib/attempt-submit";
import { prisma } from "@/lib/prisma";

/**
 * หน้าสอบส่งมาเป็นระยะขณะเปิดอยู่ (และตอนกำลังออกจากหน้า)
 * ตรวจกฎส่งอัตโนมัติก่อน แล้วค่อยบันทึกว่ายังอยู่ในหน้าสอบ
 */
export async function POST(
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

    await enforceExamRules(attemptId);
    const attempt = await prisma.examAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      select: { completedAt: true, submitReason: true },
    });
    if (attempt.completedAt) {
      return NextResponse.json({ completed: true, submitReason: attempt.submitReason });
    }

    await touchAttempt(attemptId);
    return NextResponse.json({ completed: false });
  } catch (error) {
    console.error("POST /api/attempts/:id/heartbeat error:", error);
    return NextResponse.json({ message: "ไม่สามารถอัปเดตสถานะได้" }, { status: 500 });
  }
}
