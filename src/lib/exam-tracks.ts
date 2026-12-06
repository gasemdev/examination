import type { ExamTrack } from "@/modules/dashboard/types/dashboard.types";

/** สายการสอบทั้งหมด (ใช้ได้ทั้งฝั่ง client และ server) เรียงตามที่แสดงในหน้าเว็บ */
export const EXAM_TRACKS = ["ADMINISTRATION", "FORENSIC", "OPERATIONS"] as const satisfies readonly ExamTrack[];

export const isExamTrack = (value: unknown): value is ExamTrack => EXAM_TRACKS.includes(value as ExamTrack);
