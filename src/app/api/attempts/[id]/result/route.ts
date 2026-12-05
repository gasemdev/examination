import { NextResponse } from "next/server";
import { denyUnlessAttemptOwner } from "@/lib/attempt-access";
import { loadAttemptResult } from "@/lib/attempt-result";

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

    const loaded = await loadAttemptResult(attemptId);
    if (!loaded) {
      return NextResponse.json({ message: "ไม่พบ Attempt" }, { status: 404 });
    }
    // ยังไม่ส่งข้อสอบ
    if (!loaded.completed) {
      return NextResponse.json({ message: "ยังไม่สามารถดูผลสอบได้ กรุณาส่งข้อสอบก่อน" }, { status: 400 });
    }
    return NextResponse.json(loaded.body);
  } catch (error) {
    console.error("GET /api/attempts/:id/result error:", error);

    return NextResponse.json(
      {
        message: "ไม่สามารถโหลดผลสอบได้",
      },
      { status: 500 }
    );
  }
}
