import type { Attempt } from "@/modules/exam/types/exam.types";

export async function getAttempt(attemptId: number): Promise<Attempt> {
  const response = await fetch(`/api/attempts/${attemptId}`, {
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("ไม่สามารถโหลดข้อสอบได้");
  }

  return response.json() as Promise<Attempt>;
}

export async function saveAnswer(
  attemptId: number,
  questionId: number,
  choiceId: number
): Promise<{ autoSubmitted: boolean }> {
  const response = await fetch(`/api/attempts/${attemptId}`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ questionId, choiceId }),
  });

  if (!response.ok) {
    // ข้อสอบถูกส่งไปแล้ว: ส่งอัตโนมัติ (หมดเวลา/ออกจากหน้าสอบนานเกินกำหนด) หรือส่งจากที่อื่น
    const payload = (await response.json().catch(() => null)) as { submitReason?: string } | null;
    if ((response.status === 403 && payload?.submitReason) || response.status === 409) return { autoSubmitted: true };
    throw new Error("ไม่สามารถบันทึกคำตอบได้");
  }

  return { autoSubmitted: false };
}

export async function sendHeartbeat(
  attemptId: number,
  options: { keepalive?: boolean } = {}
): Promise<{ completed: boolean; submitReason?: string | null }> {
  const response = await fetch(`/api/attempts/${attemptId}/heartbeat`, {
    method: "POST",
    credentials: "include",
    keepalive: options.keepalive,
  });

  if (!response.ok) {
    throw new Error("ไม่สามารถอัปเดตสถานะการสอบได้");
  }

  return response.json();
}
/** ทิ้งการทำข้อสอบที่ยังไม่ส่ง (สอบจริงออกกลางคัน / ทิ้งการฝึกซ้อม): ลบทิ้ง ไม่บันทึกประวัติ */
export async function discardExamAttempt(attemptId: number): Promise<void> {
  const response = await fetch(`/api/attempts/${attemptId}`, {
    method: "DELETE",
    credentials: "include",
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(payload?.message ?? "ไม่สามารถยกเลิกการสอบได้");
  }
}
