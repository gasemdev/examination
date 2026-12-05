import { NextRequest, NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import {
  MAX_SUBJECT_QUESTIONS,
  startDailyChallenge,
  startRandomExam,
  startSetAttempt,
  startSubjectPractice,
  TRACKS,
  type StartResult,
} from "@/lib/attempt-start";

function respond(result: StartResult) {
  return "error" in result
    ? NextResponse.json({ message: result.error }, { status: result.status })
    : NextResponse.json(result.attempt, { status: 201 });
}

/**
 * เริ่มทำข้อสอบ
 * - { mode: "exam", examId }: สอบจริงทั้งชุด
 * - { examId, subjectIds?, order?, count? }: ฝึกซ้อมจากชุด
 * - { mode: "subject", subjectId, count, track }: ฝึกรายวิชาจากทุกชุดในสาย
 * - { mode: "daily", track }: โจทย์ประจำวัน 10 ข้อ (วันนี้มีรอบที่ยังไม่ส่ง จะได้รอบเดิม)
 * - { mode: "random-exam", track, practice?, count? }: ข้อสอบเสมือนจริงแบบสุ่มทุกวิชาจากทุกชุดในสาย
 *   (practice = ฝึกซ้อมไม่จับเวลา จำนวน count ข้อ 1–150 ค่าเริ่มต้น 10)
 */
export async function POST(request: NextRequest) {
  try {
    // ผู้ทำข้อสอบมาจาก session เสมอ ไม่เชื่อ userId ที่ส่งมาจาก client
    const current = await getSessionUser();
    if (!current) {
      return NextResponse.json({ message: "ไม่ได้เข้าสู่ระบบ" }, { status: 401 });
    }
    const userId = current.user.id;
    const body = await request.json();

    if (body.mode === "daily" || body.mode === "random-exam") {
      const track = TRACKS.find((item) => item === body.track);
      if (!track) return NextResponse.json({ message: "track จำเป็นต้องระบุ" }, { status: 400 });
      return respond(await (body.mode === "daily" ? startDailyChallenge(userId, track) : startRandomExam(userId, track, body.practice === true ? "PRACTICE" : "EXAM", Number.isInteger(body.count) ? body.count : undefined)));
    }

    if (body.mode === "subject") {
      const subjectId = Number(body.subjectId);
      const count = Number(body.count);
      const track = TRACKS.find((item) => item === body.track);
      if (!Number.isInteger(subjectId) || subjectId <= 0 || !Number.isInteger(count) || count <= 0 || count > MAX_SUBJECT_QUESTIONS || !track) {
        return NextResponse.json({ message: "subjectId, count (1–100) และ track จำเป็นต้องระบุ" }, { status: 400 });
      }
      return respond(await startSubjectPractice(userId, { subjectId, count, track }));
    }

    const examId = Number(body.examId);
    if (!examId) {
      return NextResponse.json({ message: "examId จำเป็นต้องระบุ" }, { status: 400 });
    }

    if (body.mode === "exam") {
      return respond(await startSetAttempt(userId, examId, { mode: "exam" }));
    }

    const isPractice = body.subjectIds !== undefined || body.count !== undefined || body.order !== undefined;
    if (!isPractice) {
      return respond(await startSetAttempt(userId, examId, { mode: "legacy" }));
    }

    const subjectIds = Array.isArray(body.subjectIds)
      ? body.subjectIds.map(Number).filter((id: number) => Number.isInteger(id) && id > 0)
      : [];
    const count = Number(body.count);
    return respond(
      await startSetAttempt(userId, examId, {
        mode: "practice",
        subjectIds,
        order: body.order === "subject" ? "subject" : "random",
        count: Number.isInteger(count) && count > 0 ? count : null,
      })
    );
  } catch (error) {
    console.error("POST /api/attempts error:", error);
    return NextResponse.json({ message: "ไม่สามารถเริ่มทำข้อสอบได้" }, { status: 500 });
  }
}
