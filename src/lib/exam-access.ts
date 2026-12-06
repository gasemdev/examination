import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

/**
 * ชุดข้อสอบที่นักเรียนทำได้ คืนเงื่อนไขสำหรับ where ของ Exam: {} = ทุกชุด
 * - แอดมินจำกัดได้รายคน: User.examAccessRestricted + UserExamAccess
 * - สายของนักเรียน (User.examTracks เลือกตอนสมัคร/เริ่มทดลอง แอดมินเพิ่ม/เปลี่ยนได้): เห็นเฉพาะชุดของสายเหล่านั้น + ชุดที่ใช้ได้ทุกสาย
 */
export async function examAccessWhere(userId: number): Promise<Prisma.ExamWhereInput> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { examAccessRestricted: true, examTracks: true, examAccess: { select: { examId: true } } },
  });
  const conditions: Prisma.ExamWhereInput[] = [];
  if (user?.examAccessRestricted) conditions.push({ id: { in: user.examAccess.map((row) => row.examId) } });
  if (user?.examTracks.length) conditions.push({ OR: [{ tracks: { hasSome: user.examTracks } }, { tracks: { isEmpty: true } }] });
  return conditions.length ? { AND: conditions } : {};
}
