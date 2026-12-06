import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { EXAM_TRACKS } from "@/lib/exam-tracks";

import { getExamSchedule, getWeeklyGoal, last7Days, MAX_WEEKLY_GOAL, setExamSchedule, setWeeklyGoal, thaiDayStart, weeklyProgress } from "@/lib/activity";
import { attemptTitle } from "@/lib/attempt-questions";
import { loadAttemptResult } from "@/lib/attempt-result";
import { DEMO_EMAIL, getAdminUser, hashPassword, type AuthUser } from "@/lib/auth";
import { DEMO_UPGRADE_REQUEST, REAL_USER, demoPlaceholderIdentity } from "@/lib/demo";
import { pageOf, pageWindow, paged, requestedPage } from "@/lib/pagination";
import { enabledMissions, playerSummary, RANK_KEYS, thaiWeekStart } from "@/lib/gamification";
import { RANKED_STUDENT, gamificationSchema, getGamificationConfig, groupByUser, scoredAttemptSelect, setGamificationConfig, withPositions } from "@/lib/gamification-data";
import { prisma } from "@/lib/prisma";
import { parseQuestions, pdfLines } from "@/lib/question-pdf";

/**
 * API ของหน้าแอดมินทั้งหมดอยู่ในไฟล์นี้ (เข้าได้เฉพาะ role ADMIN)
 *   GET    /api/admin/stats
 *   users แยกตาม role: ?role=ADMIN = บัญชีผู้ดูแล (ไม่ใส่ = นักเรียน)
 *   GET    /api/admin/{questions|exams|subjects|users}         รายการ
 *   GET    /api/admin/questions/:id                            ข้อสอบ 1 ข้อพร้อมตัวเลือก
 *   POST   /api/admin/{questions|exams|subjects|users}         สร้าง
 *   PATCH  /api/admin/{questions|exams|subjects|users}/:id     แก้ไข
 *   DELETE /api/admin/{questions|exams|subjects|users}/:id     ลบ (soft delete: ตั้ง deletedAt ข้อมูลยังอยู่ในฐานข้อมูล
 *                                                              หน้าระบบไม่แสดงและกู้คืนไม่ได้ ต้องแก้ในฐานข้อมูลโดยตรง)
 *   POST   /api/admin/questions-import                         นำเข้าข้อสอบจากไฟล์ (ตรวจก่อน/บันทึก)
 *   POST   /api/admin/questions-pdf                            อ่านข้อสอบจาก PDF (ยังไม่บันทึก)
 *   GET    /api/admin/users/:id                                กิจกรรมของนักเรียน 1 คน (7 วัน, เป้าหมายสัปดาห์, สรุปคะแนน)
 *   GET    /api/admin/attempts?userId&kind&mode&status&from&to&page   รอบสอบ/ฝึกของนักเรียน (ล่าสุดก่อน)
 *   GET    /api/admin/attempts/:id                             ผลและเฉลยรายข้อของรอบนั้น
 *   GET    /api/admin/settings / PATCH /api/admin/settings     ค่าตั้งระบบ (เป้าหมายประจำสัปดาห์)
 *   GET    /api/admin/leaderboard?q&page                       อันดับแต้มสัปดาห์นี้ของนักเรียนทุกคน (ชื่อจริง) แต้มสะสม ยศ ภารกิจ เหรียญ
 */

// ข้อความ error ของ zod เป็นภาษาไทย ให้ตรงกับข้อความอื่นของ API
z.config(z.locales.th());

const PASS_PERCENT = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

type Context = { params: Promise<{ path: string[] }> };
type Handler = (input: { id: number | null; request: NextRequest; admin: AuthUser }) => Promise<NextResponse>;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });
const fail = (message: string, status = 400) => json({ message }, status);

// ---------- soft delete ----------

/** ข้อมูลที่ยังไม่ถูกลบ */
const LIVE = { deletedAt: null };
const softDelete = () => ({ deletedAt: new Date() });
/** ชื่อ/อีเมลซ้ำกับรายการที่ลบแล้ว (ฟิลด์ unique ยังจองไว้ในฐานข้อมูล) */
const inTrash = (label: string) => fail(`${label}นี้เคยใช้กับรายการที่ถูกลบไปแล้ว กรุณาใช้${label}อื่น`, 409);

// ---------- schemas ----------

const trackSchema = z.enum(["ADMINISTRATION", "FORENSIC", "OPERATIONS"]);

const questionSchema = z.object({
  question: z.string().trim().min(1),
  explanation: z.string().trim().nullish(),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
  isActive: z.boolean(),
  subjectId: z.number().int(),
  examIds: z.array(z.number().int()).default([]),
  choices: z.array(z.object({ id: z.number().int().optional(), text: z.string().trim().min(1), isCorrect: z.boolean() })).min(2).max(6)
    .refine((choices) => choices.filter((choice) => choice.isCorrect).length === 1, "ต้องมีคำตอบที่ถูก 1 ข้อ"),
});

const examSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().nullish(),
  duration: z.number().int().positive().nullish(),
  tracks: z.array(trackSchema).default([]),
  subjectIds: z.array(z.number().int()).default([]),
});

const subjectSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().trim().nullish(),
});

const userSchema = z.object({
  name: z.string().trim().nullish(),
  nameEn: z.string().trim().nullish(),
  email: z.email(),
  username: z.string().trim().nullish().transform((value) => value || null),
  password: z.string().min(6).optional().or(z.literal("").transform(() => undefined)),
  /** ใช้ตอนสร้างเท่านั้น ประเภทบัญชีเปลี่ยนภายหลังไม่ได้ */
  role: z.enum(["STUDENT", "ADMIN"]).default("STUDENT"),
  /** จำกัดชุดข้อสอบของนักเรียน: true = ทำได้เฉพาะ examIds */
  examAccessRestricted: z.boolean().default(false),
  examIds: z.array(z.number().int().positive()).default([]),
  /** สายที่นักเรียนเห็นได้ (เลือกได้หลายสาย) ว่าง = ทุกสาย / ไม่ส่งมา = ไม่เปลี่ยน */
  examTracks: z.array(z.enum(EXAM_TRACKS)).optional(),
});

/** ชื่อช่องสำหรับข้อความ error จาก zod (ฟอร์มฝั่งหน้าเว็บตรวจก่อนอยู่แล้ว อันนี้เป็นด่านสุดท้าย) */
const FIELD_LABELS: Record<string, string> = {
  question: "โจทย์", explanation: "คำอธิบายเฉลย", difficulty: "ความยาก", subjectId: "วิชา", examIds: "ชุดข้อสอบ", choices: "ตัวเลือก",
  title: "ชื่อชุด", description: "คำอธิบาย", duration: "เวลาสอบ", tracks: "สาย", subjectIds: "วิชาในชุด",
  name: "ชื่อ", nameEn: "ชื่อภาษาอังกฤษ", email: "อีเมล", username: "Username", password: "รหัสผ่าน", role: "ประเภทบัญชี", weeklyGoal: "เป้าหมายประจำสัปดาห์", examSchedule: "วันสอบจริง",
};

async function parseBody<T>(request: NextRequest, schema: z.ZodType<T>): Promise<{ data: T } | { error: NextResponse }> {
  const result = schema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = FIELD_LABELS[String(issue?.path[0] ?? "")];
    return { error: fail(issue ? (field ? `${field}: ${issue.message}` : issue.message) : "ข้อมูลไม่ถูกต้อง") };
  }
  return { data: result.data };
}

// ---------- stats ----------

const getStats: Handler = async () => {
  const [roleCounts, questionCount, activeQuestionCount, examCount, subjectCount, completed, recentAttempts, wrongByQuestion, answeredByQuestion, studentScores] = await Promise.all([
    prisma.user.groupBy({ by: ["role"], where: { ...LIVE, ...REAL_USER, approvedAt: { not: null } }, _count: true }), // ไม่นับบัญชีที่รออนุมัติและบัญชีทดลอง
    prisma.question.count({ where: LIVE }),
    prisma.question.count({ where: { ...LIVE, isActive: true } }),
    prisma.exam.count({ where: LIVE }),
    prisma.subject.count({ where: LIVE }),
    // ผู้ใช้ที่ลบแล้วและบัญชีทดลองไม่นับในสถิติ (ประวัติผู้ใช้ที่ลบแล้วยังเก็บไว้ในฐานข้อมูล)
    prisma.examAttempt.findMany({ where: { completedAt: { not: null }, user: { ...LIVE, ...REAL_USER } }, select: { score: true, completedAt: true, userId: true } }),
    prisma.examAttempt.findMany({
      where: { completedAt: { not: null }, user: { ...LIVE, ...REAL_USER } },
      orderBy: { completedAt: "desc" },
      take: 8,
      select: {
        id: true, score: true, mode: true, completedAt: true, isDaily: true, isRandomExam: true,
        user: { select: { name: true, email: true } },
        exam: { select: { title: true } },
        subject: { select: { name: true } },
      },
    }),
    prisma.answer.groupBy({ by: ["questionId"], where: { isCorrect: false }, _count: true }),
    prisma.answer.groupBy({ by: ["questionId"], where: { isCorrect: { not: null } }, _count: true }),
    // คะแนนเฉลี่ยของนักเรียนแต่ละคน จากทุกรอบที่ส่งแล้ว (ทุกโหมด)
    prisma.examAttempt.groupBy({ by: ["userId"], where: { completedAt: { not: null }, user: { role: "STUDENT", ...LIVE, ...REAL_USER } }, _avg: { score: true }, _count: true }),
  ]);
  // รออนุมัติ = สมัครเองแล้วยังไม่ตัดสิน + บัญชีทดลองที่ขอสมัครเป็นนักเรียนจริง
  const pendingStudents = await prisma.user.count({ where: { ...LIVE, OR: [{ ...REAL_USER, approvedAt: null, rejectedAt: null }, DEMO_UPGRADE_REQUEST] } });

  const scores = completed.map((attempt) => attempt.score ?? 0);
  // นับวันตามเวลาไทย เหมือนกราฟฝั่งนักเรียน
  const daily = last7Days(completed.map((attempt) => attempt.completedAt!));

  // ข้อที่ตอบผิดบ่อย (มีคนตอบอย่างน้อย 3 ครั้ง) และความแม่นยำรายวิชา
  const answered = new Map(answeredByQuestion.map((row) => [row.questionId, row._count]));
  const wrong = new Map(wrongByQuestion.map((row) => [row.questionId, row._count]));
  const questionInfo = await prisma.question.findMany({
    where: { id: { in: [...answered.keys()] }, ...LIVE },
    select: { id: true, question: true, subject: { select: { id: true, name: true } } },
  });
  const subjectTotals = new Map<number, { name: string; answered: number; correct: number }>();
  for (const info of questionInfo) {
    const total = answered.get(info.id) ?? 0;
    const entry = subjectTotals.get(info.subject.id) ?? { name: info.subject.name, answered: 0, correct: 0 };
    entry.answered += total;
    entry.correct += total - (wrong.get(info.id) ?? 0);
    subjectTotals.set(info.subject.id, entry);
  }
  const hardestQuestions = questionInfo
    .map((info) => ({ id: info.id, question: info.question, subject: info.subject.name, answered: answered.get(info.id) ?? 0, wrong: wrong.get(info.id) ?? 0 }))
    .filter((item) => item.answered >= 3)
    .sort((a, b) => b.wrong / b.answered - a.wrong / a.answered || b.answered - a.answered)
    .slice(0, 8);

  // อันดับนักเรียน: สูงสุด 5 คน และต่ำสุด 5 คน (ไม่ซ้ำกับกลุ่มสูงสุด)
  const studentNames = new Map((await prisma.user.findMany({
    where: { id: { in: studentScores.map((row) => row.userId) } },
    select: { id: true, name: true, email: true },
  })).map((user) => [user.id, user.name ?? user.email]));
  const ranked = studentScores
    .map((row) => ({ id: row.userId, name: studentNames.get(row.userId) ?? "", averageScore: Math.round(row._avg.score ?? 0), attempts: row._count }))
    .sort((a, b) => b.averageScore - a.averageScore || b.attempts - a.attempts);
  const topStudents = ranked.slice(0, 5);
  const bottomStudents = ranked.slice(5).reverse().slice(0, 5);

  return json({
    passPercent: PASS_PERCENT,
    topStudents,
    bottomStudents,
    students: roleCounts.find((row) => row.role === "STUDENT")?._count ?? 0,
    pendingStudents,
    activeStudents: new Set(completed.map((attempt) => attempt.userId)).size,
    questions: questionCount,
    activeQuestions: activeQuestionCount,
    exams: examCount,
    subjects: subjectCount,
    attempts: scores.length,
    averageScore: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : 0,
    passRate: scores.length ? Math.round((scores.filter((score) => score >= PASS_PERCENT).length / scores.length) * 100) : 0,
    daily,
    subjectAccuracy: [...subjectTotals.values()]
      .map((entry) => ({ name: entry.name, answered: entry.answered, accuracy: Math.round((entry.correct / entry.answered) * 100) }))
      .sort((a, b) => a.accuracy - b.accuracy),
    hardestQuestions,
    recentAttempts: recentAttempts.map((attempt) => ({
      id: attempt.id,
      ...attemptTitle(attempt),
      user: attempt.user.name ?? attempt.user.email,
      mode: attempt.mode,
      score: attempt.score ?? 0,
      completedAt: attempt.completedAt,
    })),
  });
};

// ---------- questions ----------

const listQuestions: Handler = async ({ request }) => {
  const params = request.nextUrl.searchParams;
  const askedPage = requestedPage(params) ?? 1;
  const search = params.get("q")?.trim();
  const subjectId = Number(params.get("subjectId")) || undefined;
  const examId = Number(params.get("examId")) || undefined;
  const difficulty = pickEnum(params.get("difficulty"), ["EASY", "MEDIUM", "HARD"] as const);
  const status = params.get("status");

  const where: Prisma.QuestionWhereInput = {
    ...LIVE,
    subjectId,
    difficulty,
    isActive: status === "active" ? true : status === "inactive" ? false : undefined,
    // examId=none: ข้อที่ไม่อยู่ในชุดใดเลย (นักเรียนจะไม่ได้ข้อเหล่านี้)
    exams: params.get("examId") === "none" ? { none: { exam: LIVE } } : examId ? { some: { examId } } : undefined,
    question: search ? { contains: search, mode: "insensitive" } : undefined,
  };
  const total = await prisma.question.count({ where });
  const { page, skip, take } = pageWindow(askedPage, total);
  const items = await prisma.question.findMany({
    where,
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }], // เพิ่มหรือแก้ไขล่าสุดก่อน
    skip,
    take,
    select: {
      id: true, question: true, difficulty: true, isActive: true,
      subject: { select: { name: true } },
      exams: { where: { exam: LIVE }, select: { exam: { select: { title: true } } } },
      _count: { select: { choices: true, answers: true } },
    },
  });
  return json(paged(items.map((item) => ({
      id: item.id,
      question: item.question,
      difficulty: item.difficulty,
      isActive: item.isActive,
      subject: item.subject.name,
      exams: item.exams.map((link) => link.exam.title),
      choiceCount: item._count.choices,
      answerCount: item._count.answers,
    })), total, page));
};

function pickEnum<T extends string>(value: string | null, allowed: readonly T[]) {
  return allowed.includes(value as T) ? (value as T) : undefined;
}

const getQuestion: Handler = async ({ id }) => {
  const question = await prisma.question.findUnique({
    where: { id: id! },
    include: { choices: { orderBy: { id: "asc" } }, exams: { select: { examId: true } } },
  });
  if (!question) return fail("ไม่พบข้อสอบ", 404);
  return json({
    id: question.id,
    question: question.question,
    explanation: question.explanation,
    difficulty: question.difficulty,
    isActive: question.isActive,
    subjectId: question.subjectId,
    examIds: question.exams.map((link) => link.examId),
    choices: question.choices.map((choice) => ({ id: choice.id, text: choice.text, isCorrect: choice.isCorrect })),
  });
};

/** ผูกข้อสอบกับชุดที่เลือก: ชุดที่เพิ่มใหม่ต่อท้ายลำดับเดิม ชุดที่ไม่เลือกแล้วถูกถอดออก */
async function syncQuestionExams(tx: Prisma.TransactionClient, questionId: number, examIds: number[]) {
  await tx.examQuestion.deleteMany({ where: { questionId, examId: { notIn: examIds } } });
  const existing = new Set((await tx.examQuestion.findMany({ where: { questionId }, select: { examId: true } })).map((row) => row.examId));
  for (const examId of examIds.filter((value) => !existing.has(value))) {
    const last = await tx.examQuestion.aggregate({ where: { examId }, _max: { order: true } });
    await tx.examQuestion.create({ data: { examId, questionId, order: (last._max.order ?? 0) + 1 } });
  }
}

const createQuestion: Handler = async ({ request }) => {
  const body = await parseBody(request, questionSchema);
  if ("error" in body) return body.error;
  const { choices, examIds, ...data } = body.data;
  const question = await prisma.$transaction(async (tx) => {
    const created = await tx.question.create({
      data: { ...data, explanation: data.explanation || null, choices: { create: choices.map(({ text, isCorrect }) => ({ text, isCorrect })) } },
    });
    await syncQuestionExams(tx, created.id, examIds);
    return created;
  });
  return json({ id: question.id }, 201);
};

const updateQuestion: Handler = async ({ id, request }) => {
  const body = await parseBody(request, questionSchema);
  if ("error" in body) return body.error;
  const { choices, examIds, ...data } = body.data;
  const questionId = id!;

  // ตัวเลือกที่ถูกเลือกตอบไปแล้วห้ามลบ (ไม่งั้นคำตอบในประวัติจะหาย) ให้แก้ข้อความแทน
  const keptIds = choices.flatMap((choice) => (choice.id ? [choice.id] : []));
  const removedWithAnswers = await prisma.choice.count({ where: { questionId, id: { notIn: keptIds }, answers: { some: {} } } });
  if (removedWithAnswers > 0) return fail("ลบตัวเลือกที่มีผู้เคยตอบแล้วไม่ได้ ให้แก้ข้อความแทน", 409);

  await prisma.$transaction(async (tx) => {
    await tx.question.update({ where: { id: questionId }, data: { ...data, explanation: data.explanation || null } });
    await tx.choice.deleteMany({ where: { questionId, id: { notIn: keptIds } } });
    for (const choice of choices) {
      if (choice.id) await tx.choice.update({ where: { id: choice.id, questionId }, data: { text: choice.text, isCorrect: choice.isCorrect } });
      else await tx.choice.create({ data: { questionId, text: choice.text, isCorrect: choice.isCorrect } });
    }
    await syncQuestionExams(tx, questionId, examIds);
  });
  return json({ id: questionId });
};

// ลบ = ซ่อนจากนักเรียนและรายการ แต่ประวัติการตอบยังอยู่ครบ (ข้อที่มีคนตอบแล้วก็ลบได้)
const deleteQuestion: Handler = async ({ id }) => {
  await prisma.question.update({ where: { id: id!, ...LIVE }, data: softDelete() });
  return json({ success: true });
};


// ---------- import questions (Excel / CSV) ----------
// หน้าเว็บอ่านไฟล์แล้วส่งแถวมาเป็น JSON (คอลัมน์ตามไฟล์ template)
// dryRun: true = ตรวจอย่างเดียว คืนผลรายแถวให้แสดงตัวอย่าง, false = บันทึกเฉพาะแถวที่ถูกต้อง

const IMPORT_MAX_ROWS = 1000;
const DIFFICULTY_ALIASES: Record<string, "EASY" | "MEDIUM" | "HARD"> = {
  "": "MEDIUM", easy: "EASY", medium: "MEDIUM", hard: "HARD", "ง่าย": "EASY", "ปานกลาง": "MEDIUM", "กลาง": "MEDIUM", "ยาก": "HARD",
};

const importSchema = z.object({
  dryRun: z.boolean(),
  rows: z.array(z.object({
    row: z.number().int(),
    question: z.string(),
    choices: z.array(z.string()).max(6),
    answer: z.string(),
    subject: z.string(),
    difficulty: z.string(),
    explanation: z.string(),
    exams: z.string(),
  })).min(1, "ไม่พบข้อมูลในไฟล์").max(IMPORT_MAX_ROWS, `นำเข้าได้ครั้งละไม่เกิน ${IMPORT_MAX_ROWS} ข้อ`),
});

const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
/** เทียบแบบหลวม: ไม่สนช่องว่าง และตัดคำนำหน้า "วิชา" / "ภาษา" (อังกฤษ = ภาษาอังกฤษ) */
const loose = (value: string) => normalize(value).replace(/\s+/g, "").replace(/^วิชา/, "").replace(/^ภาษา/, "");

/** ความคล้ายของข้อความ (Dice coefficient จากคู่ตัวอักษร) 0–1 */
function similarity(a: string, b: string) {
  const pairs = (value: string) => Array.from({ length: Math.max(0, value.length - 1) }, (_, i) => value.slice(i, i + 2));
  const left = pairs(a);
  const right = pairs(b);
  if (!left.length || !right.length) return a === b ? 1 : 0;
  const pool = [...right];
  let hits = 0;
  for (const pair of left) {
    const index = pool.indexOf(pair);
    if (index >= 0) { hits++; pool.splice(index, 1); }
  }
  return (2 * hits) / (left.length + right.length);
}

/**
 * จับคู่ชื่อที่ผู้ใช้พิมพ์ในไฟล์กับชื่อในระบบ
 * ตรงกันทุกตัว → ตรงกันแบบหลวม → มีชื่อเดียวที่ครอบกัน (เช่น "อังกฤษ" กับ "ภาษาอังกฤษ")
 * ถ้าจับคู่ไม่ได้ คืนชื่อที่ใกล้เคียงไว้แนะนำ
 */
function nameMatcher<T>(items: T[], nameOf: (item: T) => string) {
  const cache = new Map<string, { item?: T; exact: boolean; suggestions: string[] }>();
  return (raw: string) => {
    const key = normalize(raw);
    const cached = cache.get(key);
    if (cached) return cached;
    const target = loose(raw);
    const exact = items.find((item) => normalize(nameOf(item)) === key);
    const looseMatches = items.filter((item) => loose(nameOf(item)) === target);
    const containing = target.length >= 2 ? items.filter((item) => loose(nameOf(item)).includes(target) || target.includes(loose(nameOf(item)))) : [];
    const item = exact ?? (looseMatches.length === 1 ? looseMatches[0] : containing.length === 1 ? containing[0] : undefined);
    const suggestions = item ? [] : (containing.length ? containing.map(nameOf) : items
      .map((candidate) => ({ name: nameOf(candidate), score: similarity(target, loose(nameOf(candidate))) }))
      .filter((candidate) => candidate.score >= 0.3)
      .sort((a, b) => b.score - a.score)
      .map((candidate) => candidate.name)).slice(0, 3);
    const result = { item, exact: !!exact, suggestions };
    cache.set(key, result);
    return result;
  };
}

const didYouMean = (suggestions: string[]) => (suggestions.length ? ` — หมายถึง ${suggestions.map((name) => `"${name}"`).join(" หรือ ")} ใช่ไหม?` : "");

const importQuestions: Handler = async ({ request }) => {
  const body = await parseBody(request, importSchema);
  if ("error" in body) return body.error;
  const { rows, dryRun } = body.data;

  const [subjects, exams] = await Promise.all([
    prisma.subject.findMany({ where: LIVE, select: { id: true, name: true } }),
    prisma.exam.findMany({ where: LIVE, select: { id: true, title: true } }),
  ]);
  const matchSubject = nameMatcher(subjects, (subject) => subject.name);
  const matchExam = nameMatcher(exams, (exam) => exam.title);
  const existing = await prisma.question.findMany({
    where: { ...LIVE, subjectId: { in: [...new Set(rows.map((row) => matchSubject(row.subject).item?.id).filter((id): id is number => !!id))] } },
    select: { question: true, subjectId: true },
  });
  const seen = new Set(existing.map((item) => `${item.subjectId}|${normalize(item.question)}`));
  // ชื่อในไฟล์ที่จับคู่ไม่ได้ (ให้ผู้ใช้เลือกจับคู่เองในหน้าตัวอย่าง)
  const unresolved = { subjects: new Map<string, { name: string; count: number; suggestions: string[] }>(), exams: new Map<string, { name: string; count: number; suggestions: string[] }>() };
  const markUnresolved = (bucket: typeof unresolved.subjects, name: string, suggestions: string[]) => {
    const entry = bucket.get(normalize(name)) ?? { name: name.trim(), count: 0, suggestions };
    entry.count++;
    bucket.set(normalize(name), entry);
  };

  const items = rows.map((row) => {
    const errors: string[] = [];
    const question = row.question.trim();
    // ตัวเลือกว่างถูกข้าม แต่ "คำตอบ" อ้างเลขคอลัมน์เดิม (1–6)
    const filled = row.choices.map((text, index) => ({ text: text.trim(), column: index + 1 })).filter((choice) => choice.text);
    const answerColumn = Number(row.answer.trim());
    const notes: string[] = [];
    const subjectMatch = row.subject.trim() ? matchSubject(row.subject) : null;
    const subject = subjectMatch?.item;
    if (subject && !subjectMatch.exact) notes.push(`วิชา "${row.subject.trim()}" → "${subject.name}"`);
    const difficulty = DIFFICULTY_ALIASES[normalize(row.difficulty)];
    const examNames = row.exams.split(/[;,\n]/).map((name) => name.trim()).filter(Boolean);
    const examMatches = examNames.map((name) => matchExam(name));
    const matchedExams = examMatches.map((match) => match.item);
    examMatches.forEach((match, index) => { if (match.item && !match.exact) notes.push(`ชุด "${examNames[index]}" → "${match.item.title}"`); });

    if (!question) errors.push("ไม่มีโจทย์");
    if (filled.length < 2) errors.push("ต้องมีตัวเลือกอย่างน้อย 2 ข้อ");
    if (new Set(filled.map((choice) => normalize(choice.text))).size !== filled.length) errors.push("มีตัวเลือกซ้ำกัน");
    if (!row.answer.trim()) errors.push("ไม่ได้ระบุคำตอบ");
    else if (!filled.some((choice) => choice.column === answerColumn)) errors.push(`คำตอบ "${row.answer.trim()}" ไม่ตรงกับตัวเลือกที่มีข้อความ (ใส่เลข 1–6)`);
    if (!row.subject.trim()) errors.push("ไม่ได้ระบุวิชา");
    else if (!subject) {
      errors.push(`ไม่พบวิชา "${row.subject.trim()}"${didYouMean(subjectMatch!.suggestions)}`);
      markUnresolved(unresolved.subjects, row.subject, subjectMatch!.suggestions);
    }
    if (!difficulty) errors.push(`ความยาก "${row.difficulty.trim()}" ไม่ถูกต้อง (ง่าย / ปานกลาง / ยาก)`);
    examNames.forEach((name, index) => {
      if (matchedExams[index]) return;
      errors.push(`ไม่พบชุดข้อสอบ "${name}"${didYouMean(examMatches[index].suggestions)}`);
      markUnresolved(unresolved.exams, name, examMatches[index].suggestions);
    });

    // โจทย์ซ้ำ: ซ้ำกับที่มีในวิชานั้นแล้ว หรือซ้ำกับแถวก่อนหน้าในไฟล์เดียวกัน
    if (question && subject) {
      const key = `${subject.id}|${normalize(question)}`;
      if (seen.has(key)) errors.push("มีโจทย์นี้ในวิชานี้อยู่แล้ว");
      seen.add(key);
    }

    return {
      row: row.row,
      question,
      subject: subject?.name ?? row.subject.trim(),
      subjectId: subject?.id ?? 0,
      difficulty: difficulty ?? "MEDIUM",
      explanation: row.explanation.trim() || null,
      choices: filled.map((choice) => ({ text: choice.text, isCorrect: choice.column === answerColumn })),
      exams: matchedExams.filter((exam) => !!exam).map((exam) => exam!.title),
      examIds: [...new Set(matchedExams.filter((exam) => !!exam).map((exam) => exam!.id))],
      errors,
      notes,
    };
  });

  const valid = items.filter((item) => item.errors.length === 0);
  if (dryRun) {
    return json({
      valid: valid.length,
      invalid: items.length - valid.length,
      items: items.map((item) => ({
        row: item.row, question: item.question, subject: item.subject, difficulty: item.difficulty,
        choices: item.choices, exams: item.exams, errors: item.errors, notes: item.notes,
      })),
      unresolved: { subjects: [...unresolved.subjects.values()], exams: [...unresolved.exams.values()] },
    });
  }
  if (valid.length === 0) return fail("ไม่มีข้อที่นำเข้าได้");

  await prisma.$transaction(async (tx) => {
    // ลำดับในชุด: ต่อท้ายข้อที่มีอยู่ของแต่ละชุด
    const examIds = [...new Set(valid.flatMap((item) => item.examIds))];
    const nextOrder = new Map<number, number>();
    for (const examId of examIds) {
      const last = await tx.examQuestion.aggregate({ where: { examId }, _max: { order: true } });
      nextOrder.set(examId, (last._max.order ?? 0) + 1);
    }
    for (const item of valid) {
      const created = await tx.question.create({
        data: {
          question: item.question, explanation: item.explanation, difficulty: item.difficulty, isActive: true, subjectId: item.subjectId,
          choices: { create: item.choices },
        },
        select: { id: true },
      });
      if (item.examIds.length) {
        await tx.examQuestion.createMany({
          data: item.examIds.map((examId) => {
            const order = nextOrder.get(examId)!;
            nextOrder.set(examId, order + 1);
            return { examId, questionId: created.id, order };
          }),
        });
      }
    }
  }, { timeout: 60_000 });

  return json({ imported: valid.length, skipped: items.length - valid.length }, 201);
};

/** อ่านข้อสอบจาก PDF (multipart: file) คืนรายการข้อให้หน้าเว็บส่งต่อไปตรวจด้วย questions-import */
const PDF_MAX_BYTES = 10 * 1024 * 1024;

const readQuestionPdf: Handler = async ({ request }) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return fail("ไม่พบไฟล์");
  if (file.size > PDF_MAX_BYTES) return fail("ไฟล์ PDF ต้องไม่เกิน 10 MB");

  let lines: string[];
  try {
    lines = await pdfLines(new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    console.error("PDF read error:", error);
    return fail("อ่านไฟล์ PDF ไม่สำเร็จ ไฟล์อาจเสียหายหรือมีรหัสผ่าน");
  }
  if (lines.length === 0) return fail("PDF นี้ไม่มีข้อความที่อ่านได้ อาจเป็นไฟล์สแกน (รูปภาพ) กรุณาใช้ PDF ที่พิมพ์จากโปรแกรม หรือแปลงเป็น Excel");

  const questions = parseQuestions(lines);
  if (questions.length === 0) return fail("ไม่พบข้อสอบในไฟล์ PDF กรุณาตรวจรูปแบบ: ขึ้นต้นข้อด้วย \"1.\" และตัวเลือกด้วย \"ก.\" \"ข.\" ...");
  return json({ questions });
};

// ---------- exams ----------

/** ?page= แบ่งหน้า (แท็บชุดข้อสอบ) / ไม่ส่ง page = ทั้งหมด (ตัวเลือกในฟอร์มและตัวกรอง) */
const listExams: Handler = async ({ request }) => {
  const askedPage = requestedPage(request.nextUrl.searchParams);
  const total = askedPage === null ? 0 : await prisma.exam.count({ where: LIVE });
  const window = askedPage === null ? null : pageWindow(askedPage, total);
  const exams = await prisma.exam.findMany({
    where: LIVE,
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }], // เพิ่มหรือแก้ไขล่าสุดก่อน
    ...(window ? { skip: window.skip, take: window.take } : {}),
    include: { subjects: { select: { subjectId: true } }, _count: { select: { questions: { where: { question: LIVE } }, attempts: true } } },
  });
  // ข้อที่อยู่ในชุดนี้ชุดเดียว: ถ้าลบชุดนี้ นักเรียนจะไม่ได้ข้อเหล่านี้อีก (นักเรียนได้ข้อสอบผ่านชุดเท่านั้น)
  const links = await prisma.examQuestion.findMany({ where: { exam: LIVE, question: LIVE }, select: { examId: true, questionId: true } });
  const setCount = new Map<number, number>();
  for (const link of links) setCount.set(link.questionId, (setCount.get(link.questionId) ?? 0) + 1);
  const onlyHere = new Map<number, number>();
  for (const link of links) if (setCount.get(link.questionId) === 1) onlyHere.set(link.examId, (onlyHere.get(link.examId) ?? 0) + 1);
  const rows = exams.map((exam) => ({
    id: exam.id,
    title: exam.title,
    description: exam.description,
    duration: exam.duration,
    tracks: exam.tracks,
    subjectIds: exam.subjects.map((link) => link.subjectId),
    questionCount: exam._count.questions,
    attemptCount: exam._count.attempts,
    onlyHereCount: onlyHere.get(exam.id) ?? 0,
  }));
  return json(window ? paged(rows, total, window.page) : rows);
};

const createExam: Handler = async ({ request }) => {
  const body = await parseBody(request, examSchema);
  if ("error" in body) return body.error;
  const { subjectIds, ...data } = body.data;
  const exam = await prisma.exam.create({
    data: { ...data, description: data.description || null, duration: data.duration ?? null, subjects: { create: subjectIds.map((subjectId) => ({ subjectId })) } },
  });
  return json({ id: exam.id }, 201);
};

const updateExam: Handler = async ({ id, request }) => {
  const body = await parseBody(request, examSchema);
  if ("error" in body) return body.error;
  const { subjectIds, ...data } = body.data;
  await prisma.exam.update({
    where: { id: id! },
    data: {
      ...data,
      description: data.description || null,
      duration: data.duration ?? null,
      subjects: { deleteMany: {}, create: subjectIds.map((subjectId) => ({ subjectId })) },
    },
  });
  return json({ id });
};

// ลบ = นักเรียนไม่เห็นชุดนี้และข้อในชุดไม่ถูกสุ่มจากชุดนี้ ประวัติการสอบยังอยู่
const deleteExam: Handler = async ({ id }) => {
  await prisma.exam.update({ where: { id: id!, ...LIVE }, data: softDelete() });
  return json({ success: true });
};


// ---------- subjects ----------

/** ?page= แบ่งหน้า (แท็บวิชา) / ไม่ส่ง page = ทั้งหมด (ตัวเลือกในฟอร์มและตัวกรอง) */
const listSubjects: Handler = async ({ request }) => {
  const askedPage = requestedPage(request.nextUrl.searchParams);
  const total = askedPage === null ? 0 : await prisma.subject.count({ where: LIVE });
  const window = askedPage === null ? null : pageWindow(askedPage, total);
  const subjects = await prisma.subject.findMany({
    where: LIVE,
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }], // เพิ่มหรือแก้ไขล่าสุดก่อน
    ...(window ? { skip: window.skip, take: window.take } : {}),
    include: { _count: { select: { questions: { where: LIVE }, exams: { where: { exam: LIVE } } } } },
  });
  const rows = subjects.map((subject) => ({
    id: subject.id,
    name: subject.name,
    description: subject.description,
    questionCount: subject._count.questions,
    examCount: subject._count.exams,
  }));
  return json(window ? paged(rows, total, window.page) : rows);
};

const createSubject: Handler = async ({ request }) => {
  const body = await parseBody(request, subjectSchema);
  if ("error" in body) return body.error;
  const taken = await prisma.subject.findUnique({ where: { name: body.data.name }, select: { deletedAt: true } });
  if (taken?.deletedAt) return inTrash("ชื่อวิชา");
  const subject = await prisma.subject.create({ data: { ...body.data, description: body.data.description || null } });
  return json({ id: subject.id }, 201);
};

const updateSubject: Handler = async ({ id, request }) => {
  const body = await parseBody(request, subjectSchema);
  if ("error" in body) return body.error;
  const taken = await prisma.subject.findUnique({ where: { name: body.data.name }, select: { id: true, deletedAt: true } });
  if (taken?.deletedAt && taken.id !== id) return inTrash("ชื่อวิชา");
  await prisma.subject.update({ where: { id: id! }, data: { ...body.data, description: body.data.description || null } });
  return json({ id });
};

const deleteSubject: Handler = async ({ id }) => {
  const questions = await prisma.question.count({ where: { subjectId: id!, ...LIVE } });
  if (questions > 0) return fail(`วิชานี้ยังมีข้อสอบ ${questions} ข้อ ลบหรือย้ายข้อสอบออกก่อน`, 409);
  await prisma.subject.update({ where: { id: id!, ...LIVE }, data: softDelete() });
  return json({ success: true });
};


// ---------- users (นักเรียนและผู้ดูแลแยกรายการกัน ประเภทบัญชีกำหนดตอนสร้าง) ----------

const userListSelect = {
  id: true, name: true, nameEn: true, email: true, username: true, createdAt: true, approvedAt: true, rejectedAt: true, examAccessRestricted: true, examTracks: true,
  googleId: true, passwordHash: true, demoExpiresAt: true, demoUpgradeAt: true,
  examAccess: { where: { exam: LIVE }, select: { examId: true } },
  attempts: { where: { completedAt: { not: null } }, select: { score: true, completedAt: true } },
} satisfies Prisma.UserSelect;

function toUserRow({ attempts, googleId, passwordHash, examAccess, demoUpgradeAt, ...user }: Prisma.UserGetPayload<{ select: typeof userListSelect }>) {
  const demoUpgrade = user.demoExpiresAt !== null && demoUpgradeAt !== null;
  return {
    ...user,
    pending: (user.approvedAt === null && user.rejectedAt === null) || demoUpgrade,
    /** บัญชีทดลองที่ขอสมัครเป็นนักเรียนจริง (อนุมัติ = เก็บผลสอบเดิม, ต้องอนุมัติก่อน demoExpiresAt) */
    demoUpgrade,
    rejected: user.approvedAt === null && user.rejectedAt !== null,
    viaGoogle: googleId !== null,
    hasPassword: passwordHash !== null,
    isDemo: user.email === DEMO_EMAIL,
    examIds: examAccess.map((row) => row.examId),
    attemptCount: attempts.length,
    averageScore: attempts.length ? Math.round(attempts.reduce((sum, attempt) => sum + (attempt.score ?? 0), 0) / attempts.length) : null,
    lastActiveAt: attempts.reduce<Date | null>((latest, attempt) => (!latest || attempt.completedAt! > latest ? attempt.completedAt : latest), null),
  };
}

/**
 * ?page= แบ่งหน้า (แท็บนักเรียน/ผู้ดูแล): บัญชีรออนุมัติขึ้นก่อน แล้วตามด้วยบัญชีอื่น (แก้ไขล่าสุดก่อน)
 * ?pending=1 เฉพาะรออนุมัติ / ไม่ส่ง page = ทั้งหมด (ตัวเลือกนักเรียนในแท็บกิจกรรม)
 */
const listUsers: Handler = async ({ request }) => {
  const params = request.nextUrl.searchParams;
  const search = params.get("q")?.trim();
  const role = params.get("role") === "ADMIN" ? "ADMIN" : "STUDENT";
  // บัญชีทดลองชั่วคราวไม่แสดง ยกเว้นที่ขอสมัครเป็นนักเรียนจริง (แสดงในส่วนรออนุมัติ) / บัญชีแม่แบบแสดงตามปกติ
  const visible: Prisma.UserWhereInput = { OR: [{ demoExpiresAt: null }, DEMO_UPGRADE_REQUEST] };
  const where: Prisma.UserWhereInput = search
    ? { role, ...LIVE, AND: [visible], OR: [{ name: { contains: search, mode: "insensitive" } }, { nameEn: { contains: search, mode: "insensitive" } }, { email: { contains: search, mode: "insensitive" } }, { username: { contains: search, mode: "insensitive" } }] }
    : { role, ...LIVE, AND: [visible] };
  const orderBy: Prisma.UserOrderByWithRelationInput[] = [{ updatedAt: "desc" }, { id: "desc" }]; // เพิ่มหรือแก้ไขล่าสุดก่อน

  const askedPage = requestedPage(params);
  if (askedPage === null) {
    return json((await prisma.user.findMany({ where, orderBy, select: userListSelect })).map(toUserRow));
  }

  const pending: Prisma.UserWhereInput = { OR: [{ approvedAt: null, rejectedAt: null }, DEMO_UPGRADE_REQUEST] };
  const pendingWhere: Prisma.UserWhereInput = { AND: [where, pending] };
  const otherWhere: Prisma.UserWhereInput = { AND: [where, { NOT: pending }] };
  const pendingOnly = params.get("pending") === "1";
  const [pendingCount, otherCount] = await Promise.all([prisma.user.count({ where: pendingWhere }), pendingOnly ? 0 : prisma.user.count({ where: otherWhere })]);
  const total = pendingCount + otherCount;
  const { page, skip, take } = pageWindow(askedPage, total);
  // หน้านี้อาจคร่อมทั้งส่วนรออนุมัติและส่วนที่เหลือ
  const pendingRows = skip < pendingCount ? await prisma.user.findMany({ where: pendingWhere, orderBy, skip, take, select: userListSelect }) : [];
  const otherTake = take - pendingRows.length;
  const otherRows = !pendingOnly && otherTake > 0
    ? await prisma.user.findMany({ where: otherWhere, orderBy, skip: Math.max(0, skip - pendingCount), take: otherTake, select: userListSelect })
    : [];
  return json({ ...paged([...pendingRows, ...otherRows].map(toUserRow), total, page), pendingCount });
};

const createUser: Handler = async ({ request }) => {
  const body = await parseBody(request, userSchema);
  if ("error" in body) return body.error;
  const { password, examAccessRestricted, examIds, examTracks, ...data } = body.data;
  if (!password) return fail("กรุณาตั้งรหัสผ่านอย่างน้อย 6 ตัวอักษร");
  if (await userInTrash(data.email, data.username)) return inTrash("อีเมลหรือ Username ");
  const access = examAccessData(data.role, examAccessRestricted, examIds);
  if ("error" in access) return access.error;
  // บัญชีที่แอดมินสร้างอนุมัติแล้วทันที
  const user = await prisma.user.create({
    data: { ...data, name: data.name || null, nameEn: data.nameEn || null, passwordHash: await hashPassword(password), approvedAt: new Date(), examTracks: data.role === "STUDENT" ? [...new Set(examTracks ?? [])] : [], examAccessRestricted: access.restricted, examAccess: { create: access.examIds.map((examId) => ({ examId })) } },
  });
  return json({ id: user.id }, 201);
};

const updateUser: Handler = async ({ id, request, admin }) => {
  const body = await parseBody(request, userSchema);
  if ("error" in body) return body.error;
  const { password, name, nameEn, email, username, examAccessRestricted, examIds, examTracks } = body.data;
  if (await userInTrash(email, username, id!)) return inTrash("อีเมลหรือ Username ");
  const existing = await prisma.user.findUnique({ where: { id: id!, ...LIVE }, select: { role: true, approvedAt: true } });
  if (!existing) return fail("ไม่พบผู้ใช้", 404);
  if (!existing.approvedAt) return fail("บัญชีนี้ยังไม่ได้รับอนุมัติ อนุมัติก่อนจึงแก้ไขได้", 409);
  const access = examAccessData(existing.role, examAccessRestricted, examIds);
  if ("error" in access) return access.error;
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: id! },
      data: { name: name || null, nameEn: nameEn || null, email, username, examAccessRestricted: access.restricted, ...(examTracks !== undefined && existing.role === "STUDENT" ? { examTracks: [...new Set(examTracks)] } : {}), ...(password ? { passwordHash: await hashPassword(password) } : {}) },
    });
    await tx.userExamAccess.deleteMany({ where: { userId: id! } });
    if (access.examIds.length > 0) await tx.userExamAccess.createMany({ data: access.examIds.map((examId) => ({ userId: id!, examId })) });
    // เปลี่ยนรหัสผ่านแล้ว ให้ทุกเครื่องของผู้ใช้นั้นต้องเข้าสู่ระบบใหม่
    if (password && id !== admin.id) await tx.session.deleteMany({ where: { userId: id! } });
  });
  return json({ id });
};

/** ตรวจการจำกัดชุดข้อสอบ: ใช้กับนักเรียนเท่านั้น และถ้าจำกัดต้องเลือกอย่างน้อย 1 ชุดที่ยังไม่ถูกลบ */
function examAccessData(role: string, restricted: boolean, examIds: number[]): { restricted: boolean; examIds: number[] } | { error: NextResponse } {
  if (role !== "STUDENT" || !restricted) return { restricted: false, examIds: [] };
  const unique = [...new Set(examIds)];
  if (unique.length === 0) return { error: fail("จำกัดชุดข้อสอบแล้ว ต้องเลือกอย่างน้อย 1 ชุด") };
  return { restricted: true, examIds: unique };
}

/**
 * POST users/:id { approve: true | false } ตัดสินบัญชีที่สมัครเอง (ปกติหรือ Google)
 * - อนุมัติ: เข้าสู่ระบบได้ (บัญชีที่ไม่อนุมัติไปแล้ว เปลี่ยนเป็นอนุมัติได้)
 * - ไม่อนุมัติ: เก็บบัญชีไว้ แสดงในรายการว่าไม่อนุมัติ เข้าสู่ระบบไม่ได้
 */
const decideUser: Handler = async ({ id, request }) => {
  const body = await parseBody(request, z.object({ approve: z.boolean().default(true) }));
  if ("error" in body) return body.error;
  const user = await prisma.user.findUnique({ where: { id: id!, ...LIVE }, select: { approvedAt: true, rejectedAt: true, demoExpiresAt: true, demoUpgradeAt: true } });
  if (!user) return fail("ไม่พบผู้ใช้", 404);
  // บัญชีทดลองขอสมัครเป็นนักเรียนจริง: อนุมัติ = เป็นนักเรียนปกติ เก็บผลสอบเดิม ไม่หมดอายุแล้ว
  // ไม่อนุมัติ = ถอนข้อมูลที่ขอ (คืนอีเมลให้ใช้ที่อื่นได้) กลับเป็นบัญชีทดลองจนหมดอายุ
  if (user.demoExpiresAt && user.demoUpgradeAt) {
    if (user.demoExpiresAt <= new Date()) return fail("บัญชีทดลองนี้หมดอายุแล้ว", 409);
    await prisma.user.update({
      where: { id: id! },
      data: body.data.approve
        ? { demoExpiresAt: null, demoKeyHash: null, demoUpgradeAt: null, approvedAt: new Date(), rejectedAt: null }
        : { ...demoPlaceholderIdentity(), passwordHash: null, googleId: null, demoUpgradeAt: null },
    });
    return json({ id });
  }
  // อนุมัติแล้วเปลี่ยนกลับไม่ได้ (ใช้ปุ่มลบแทน) / ไม่อนุมัติแล้วเปลี่ยนเป็นอนุมัติได้
  if (user.approvedAt) return fail("บัญชีนี้อนุมัติไปแล้ว", 409);
  if (!body.data.approve && user.rejectedAt) return fail("บัญชีนี้ไม่ได้รับการอนุมัติไปแล้ว", 409);
  await prisma.user.update({
    where: { id: id! },
    data: body.data.approve ? { approvedAt: new Date(), rejectedAt: null } : { rejectedAt: new Date() },
  });
  return json({ id });
};

/** อีเมล/username ซ้ำกับบัญชีที่ลบแล้วหรือไม่ (ไม่นับบัญชี exceptId) */
async function userInTrash(email: string, username: string | null, exceptId?: number) {
  const found = await prisma.user.findFirst({
    where: { id: { not: exceptId }, deletedAt: { not: null }, OR: [{ email: email.toLowerCase() }, ...(username ? [{ username }] : [])] },
    select: { id: true },
  });
  return !!found;
}

// ลบ = เข้าสู่ระบบไม่ได้และไม่แสดงในรายการ/สถิติ ประวัติการสอบยังอยู่ในฐานข้อมูล
const deleteUser: Handler = async ({ id, admin }) => {
  if (id === admin.id) return fail("ลบบัญชีของตัวเองไม่ได้", 409);
  await prisma.$transaction([
    prisma.user.update({ where: { id: id!, ...LIVE }, data: softDelete() }),
    prisma.session.deleteMany({ where: { userId: id! } }),
  ]);
  return json({ success: true });
};


// ---------- activity (กิจกรรมการทำข้อสอบของนักเรียน) ----------

/** วันเวลาสอบ: ISO มีเขตเวลา เช่น 2027-02-27T09:00:00+07:00 */
const examDateSchema = z.string().refine((value) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(value) && !Number.isNaN(Date.parse(value)), "วันเวลาไม่ถูกต้อง");
const settingsSchema = z.object({
  weeklyGoal: z.number().int().min(1).max(MAX_WEEKLY_GOAL).optional(),
  examSchedule: z.object({ ADMINISTRATION: examDateSchema, FORENSIC: examDateSchema, OPERATIONS: examDateSchema }).partial().optional(),
});

const getSettings: Handler = async () => json({ weeklyGoal: await getWeeklyGoal(), examSchedule: await getExamSchedule() });

const updateSettings: Handler = async ({ request }) => {
  const body = await parseBody(request, settingsSchema);
  if ("error" in body) return body.error;
  if (body.data.weeklyGoal !== undefined) await setWeeklyGoal(body.data.weeklyGoal);
  if (body.data.examSchedule) await setExamSchedule(body.data.examSchedule);
  return json({ weeklyGoal: await getWeeklyGoal(), examSchedule: await getExamSchedule() });
};

/** กิจกรรมของนักเรียน 1 คน: กราฟ 7 วัน เป้าหมายสัปดาห์ และสรุปคะแนน */
const getUserActivity: Handler = async ({ id }) => {
  const user = await prisma.user.findUnique({ where: { id: id!, ...LIVE }, select: { id: true, name: true, email: true, username: true, role: true, createdAt: true } });
  if (!user) return fail("ไม่พบผู้ใช้", 404);
  const [completed, inProgress, weeklyGoal] = await Promise.all([
    prisma.examAttempt.findMany({ where: { userId: user.id, completedAt: { not: null } }, select: { score: true, completedAt: true } }),
    prisma.examAttempt.count({ where: { userId: user.id, completedAt: null } }),
    getWeeklyGoal(),
  ]);
  const dates = completed.map((attempt) => attempt.completedAt!);
  const scores = completed.map((attempt) => attempt.score ?? 0);
  return json({
    user,
    passPercent: PASS_PERCENT,
    completedAttempts: completed.length,
    inProgress,
    averageScore: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null,
    passRate: scores.length ? Math.round((scores.filter((score) => score >= PASS_PERCENT).length / scores.length) * 100) : null,
    lastActiveAt: dates.reduce<Date | null>((latest, date) => (!latest || date > latest ? date : latest), null),
    last7Days: last7Days(dates),
    ...weeklyProgress(dates, weeklyGoal),
  });
};

/** ประเภทรอบ: ชุดข้อสอบ / สุ่มทุกชุด / ฝึกรายวิชา / โจทย์ประจำวัน */
const ATTEMPT_KINDS = ["set", "random", "subject", "daily"] as const;
const kindWhere = (kind: (typeof ATTEMPT_KINDS)[number] | undefined): Prisma.ExamAttemptWhereInput => {
  if (kind === "daily") return { isDaily: true };
  if (kind === "random") return { isRandomExam: true };
  if (kind === "subject") return { subjectId: { not: null } };
  if (kind === "set") return { isDaily: false, isRandomExam: false, subjectId: null };
  return {};
};
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const listAttempts: Handler = async ({ request }) => {
  const params = request.nextUrl.searchParams;
  const askedPage = requestedPage(params) ?? 1;
  const status = params.get("status");
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const where: Prisma.ExamAttemptWhereInput = {
    ...kindWhere(pickEnum(params.get("kind"), ATTEMPT_KINDS)),
    userId: Number(params.get("userId")) || undefined,
    // เฉพาะนักเรียนที่ยังไม่ถูกลบ ไม่รวมบัญชีทดลองชั่วคราว
    user: { role: "STUDENT", ...LIVE, demoExpiresAt: null },
    mode: pickEnum(params.get("mode"), ["EXAM", "PRACTICE"] as const),
    completedAt: status === "completed" ? { not: null } : status === "inProgress" ? null : undefined,
    // ช่วงวันที่เริ่มทำ (วันตามเวลาไทย ถึงวันที่ "to" ทั้งวัน)
    startedAt: {
      gte: DATE_PATTERN.test(from) ? thaiDayStart(from) : undefined,
      lt: DATE_PATTERN.test(to) ? new Date(thaiDayStart(to).getTime() + DAY_MS) : undefined,
    },
  };
  const total = await prisma.examAttempt.count({ where });
  const { page, skip, take } = pageWindow(askedPage, total);
  const attempts = await prisma.examAttempt.findMany({
    where,
    orderBy: [{ startedAt: "desc" }, { id: "desc" }], // เริ่มทำล่าสุดก่อน
    skip,
    take,
    select: {
      id: true, mode: true, score: true, startedAt: true, completedAt: true, submitReason: true, isDaily: true, isRandomExam: true, questionIds: true,
      user: { select: { id: true, name: true, email: true } },
      exam: { select: { title: true, _count: { select: { questions: true } } } },
      subject: { select: { name: true } },
      answers: { select: { isCorrect: true } },
    },
  });
  return json({
    ...paged(attempts.map((attempt) => ({
      id: attempt.id,
      ...attemptTitle(attempt),
      user: { id: attempt.user.id, name: attempt.user.name ?? attempt.user.email },
      mode: attempt.mode,
      score: attempt.score,
      questionCount: attempt.questionIds.length || attempt.exam._count.questions,
      answered: attempt.answers.length,
      correct: attempt.answers.filter((answer) => answer.isCorrect === true).length,
      startedAt: attempt.startedAt,
      completedAt: attempt.completedAt,
      submitReason: attempt.submitReason,
    })), total, page),
    passPercent: PASS_PERCENT,
  });
};

/** ผลและเฉลยรายข้อของรอบหนึ่ง (รอบที่ยังไม่ส่งก็ดูได้ เห็นเท่าที่ตอบไว้) */
const getAttempt: Handler = async ({ id }) => {
  const loaded = await loadAttemptResult(id!);
  if (!loaded) return fail("ไม่พบรอบการสอบ", 404);
  return json({ user: { id: loaded.user.id, name: loaded.user.name ?? loaded.user.email }, passPercent: PASS_PERCENT, ...loaded.body });
};

// ---------- router ----------

// ---------- leaderboard (อันดับและภารกิจ) ----------

/**
 * นักเรียนจริงทุกคน เรียงตามแต้มสัปดาห์นี้ (เท่ากันเรียงตามแต้มสะสม) แอดมินเห็นชื่อเต็มและอีเมล
 * ยังไม่มีแต้มสัปดาห์นี้ = ไม่มีอันดับ (position null) ค้นหาด้วยชื่อ/อีเมล (?q) ไม่ทำให้อันดับเปลี่ยน
 */
const getLeaderboard: Handler = async ({ request }) => {
  const params = request.nextUrl.searchParams;
  const search = params.get("q")?.trim().toLowerCase();
  const now = new Date();
  const [config, students, attempts] = await Promise.all([
    getGamificationConfig(),
    prisma.user.findMany({ where: RANKED_STUDENT, select: { id: true, name: true, nameEn: true, email: true } }),
    prisma.examAttempt.findMany({ where: { completedAt: { not: null }, user: RANKED_STUDENT }, select: scoredAttemptSelect }),
  ]);
  const history = groupByUser(attempts);
  const rows = students
    .map((student) => {
      const summary = playerSummary(history.get(student.id) ?? [], config, now);
      return {
        ...student,
        points: summary.weekPoints,
        totalPoints: summary.totalPoints,
        rank: summary.rank.key,
        missionsDone: summary.missions.filter((mission) => mission.done).map((mission) => mission.key),
        badges: summary.badges.reduce((sum, badge) => sum + badge.count, 0),
        // รายละเอียดสำหรับกดดูรายคน
        rankInfo: summary.rank,
        missions: summary.missions,
        badgeCounts: summary.badges,
        attempts: (history.get(student.id) ?? []).length,
      };
    })
    .sort((a, b) => b.points - a.points || b.totalPoints - a.totalPoints || a.id - b.id);
  const positioned = withPositions(rows).map((row) => ({ ...row, position: row.points > 0 ? row.position : null }));
  const filtered = search
    ? positioned.filter((row) => [row.name, row.nameEn, row.email].some((value) => value?.toLowerCase().includes(search)))
    : positioned;
  // สถิติภาพรวม (นับจากนักเรียนทุกคน ไม่ขึ้นกับคำค้น)
  const active = rows.filter((row) => row.points > 0);
  const stats = {
    students: rows.length,
    activeThisWeek: active.length,
    weekPoints: active.reduce((sum, row) => sum + row.points, 0),
    averageWeekPoints: active.length ? Math.round(active.reduce((sum, row) => sum + row.points, 0) / active.length) : 0,
    topWeekPoints: rows[0]?.points ?? 0,
    totalBadges: rows.reduce((sum, row) => sum + row.badges, 0),
    missions: enabledMissions(config).map((key) => ({ key, done: rows.filter((row) => row.missionsDone.includes(key)).length, bonus: config.missions[key].bonus, target: config.missions[key].target })),
    ranks: RANK_KEYS.map((key, index) => ({ key, minPoints: config.rankPoints[index], count: rows.filter((row) => row.rank === key).length })),
  };
  return json({ weekStart: thaiWeekStart(now).toISOString(), stats, ...pageOf(filtered, requestedPage(params) ?? 1) });
};

/** ค่าตั้งแต้ม ภารกิจ และยศ (เปลี่ยนแล้วแต้มทุกคนคิดใหม่ทันที เพราะคำนวณจากผลสอบเสมอ) */
const getGamification: Handler = async () => json(await getGamificationConfig());

const updateGamification: Handler = async ({ request }) => {
  const body = await parseBody(request, gamificationSchema);
  if ("error" in body) return body.error;
  await setGamificationConfig(body.data);
  return json(await getGamificationConfig());
};

const routes: Record<string, Partial<Record<"GET" | "POST" | "PATCH" | "DELETE", { list?: Handler; item?: Handler }>>> = {
  settings: { GET: { list: getSettings }, PATCH: { list: updateSettings } },
  attempts: { GET: { list: listAttempts, item: getAttempt } },
  stats: { GET: { list: getStats } },
  leaderboard: { GET: { list: getLeaderboard } },
  gamification: { GET: { list: getGamification }, PATCH: { list: updateGamification } },
  "questions-import": { POST: { list: importQuestions } },
  "questions-pdf": { POST: { list: readQuestionPdf } },
  questions: { GET: { list: listQuestions, item: getQuestion }, POST: { list: createQuestion }, PATCH: { item: updateQuestion }, DELETE: { item: deleteQuestion } },
  exams: { GET: { list: listExams }, POST: { list: createExam }, PATCH: { item: updateExam }, DELETE: { item: deleteExam } },
  subjects: { GET: { list: listSubjects }, POST: { list: createSubject }, PATCH: { item: updateSubject }, DELETE: { item: deleteSubject } },
  users: { GET: { list: listUsers, item: getUserActivity }, POST: { list: createUser, item: decideUser }, PATCH: { item: updateUser }, DELETE: { item: deleteUser } },
};

function handle(method: "GET" | "POST" | "PATCH" | "DELETE") {
  return async (request: NextRequest, { params }: Context) => {
    const auth = await getAdminUser();
    if ("status" in auth) return fail(auth.status === 401 ? "ไม่ได้เข้าสู่ระบบ" : "ต้องเป็นผู้ดูแลระบบ", auth.status);

    const [resource, rawId, ...rest] = (await params).path;
    const id = rawId === undefined ? null : Number(rawId);
    if (rest.length > 0 || (id !== null && !Number.isInteger(id))) return fail("ไม่พบหน้า", 404);
    const handler = routes[resource]?.[method]?.[id === null ? "list" : "item"];
    if (!handler) return fail("ไม่พบหน้า", 404);

    try {
      return await handler({ id, request, admin: auth.user });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") return fail("ข้อมูลนี้มีอยู่แล้ว (ซ้ำ)", 409);
        if (error.code === "P2025") return fail("ไม่พบข้อมูล", 404);
        if (error.code === "P2003") return fail("ข้อมูลนี้ถูกใช้งานอยู่ ลบไม่ได้", 409);
      }
      console.error(`${method} /api/admin/${resource} error:`, error);
      return fail("เกิดข้อผิดพลาด", 500);
    }
  };
}

export const GET = handle("GET");
export const POST = handle("POST");
export const PATCH = handle("PATCH");
export const DELETE = handle("DELETE");
