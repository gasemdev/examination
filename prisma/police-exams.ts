// นำเข้าชุดข้อสอบนายสิบตำรวจทั้งหมดใน prisma/data
// ชุดที่มีอยู่แล้ว (ตามชื่อ) จะถูกข้าม จึงรันซ้ำได้ไม่เกิดข้อมูลซ้ำ

import { createHash } from "node:crypto";

import type { PrismaClient } from "@prisma/client";

import { policeExamSet1 } from "./data/police-exam-set-1";
import { policeExamSet2 } from "./data/police-exam-set-2";
import { policeExamSet3 } from "./data/police-exam-set-3";
import type { ExamSetData } from "./data/types";
import { blueprintFor, blueprintRank } from "../src/lib/exam-blueprint";

/** เพิ่มชุดใหม่: สร้างไฟล์ใน prisma/data แล้วใส่ไว้ในรายการนี้ */
export const policeExamSets: ExamSetData[] = [policeExamSet1, policeExamSet2, policeExamSet3];


// สลับตำแหน่งตัวเลือกแบบคงที่ (ผลเหมือนเดิมทุกครั้งสำหรับคำถามเดิม)
function stableShuffle<T>(items: T[], key: string): T[] {
  const result = [...items];
  const hash = createHash("sha256").update(key).digest();
  for (let i = result.length - 1; i > 0; i--) {
    const j = hash[i] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** โครงสร้างข้อสอบของชุด: ทุกสายของชุดต้องใช้โครงสร้างเดียวกัน (ไม่ระบุสาย = โครงสร้างสายอำนวยการ) */
function setBlueprint(set: ExamSetData) {
  const blueprints = [...new Set((set.examInfo.tracks.length ? set.examInfo.tracks : ["ADMINISTRATION" as const]).map(blueprintFor))];
  if (blueprints.length > 1) throw new Error(`${set.examInfo.title}: สายในชุดนี้ใช้โครงสร้างข้อสอบต่างกัน แยกเป็นคนละชุด`);
  return blueprints[0];
}

// ทุกชุดต้องมีวิชาและจำนวนข้อตรงตามโครงสร้างของสาย
function validate(set: ExamSetData) {
  const title = set.examInfo.title;
  const blueprint = setBlueprint(set);
  for (const { subject, count } of blueprint) {
    const actual = set.subjectSets.find((item) => item.name === subject)?.questions.length ?? 0;
    if (actual !== count) throw new Error(`${title}: วิชา${subject} ต้องมี ${count} ข้อ แต่มี ${actual} ข้อ`);
  }
  const extra = set.subjectSets.filter((item) => blueprintRank(item.name, blueprint) === blueprint.length);
  if (extra.length > 0) throw new Error(`${title}: มีวิชาที่ไม่อยู่ในโครงสร้างข้อสอบ: ${extra.map((item) => item.name).join(", ")}`);
  for (const subject of set.subjectSets) {
    for (const row of subject.questions) {
      if (new Set(row.slice(1, 5)).size !== 4) throw new Error(`${title}: ตัวเลือกซ้ำกันในข้อ "${row[0]}"`);
    }
  }
}

async function seedExamSet(prisma: PrismaClient, set: ExamSetData) {
  validate(set);

  const existing = await prisma.exam.findFirst({ where: { title: set.examInfo.title } });
  if (existing) {
    console.log(`⏭️  มีชุด "${set.examInfo.title}" อยู่แล้ว (id ${existing.id}) ข้าม`);
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      const exam = await tx.exam.create({ data: set.examInfo });
      let order = 1;

      // นำเข้าตามลำดับวิชาของโครงสร้างข้อสอบ ไม่ว่าในไฟล์จะเรียงอย่างไร
      const blueprint = setBlueprint(set);
      const orderedSubjects = [...set.subjectSets].sort((a, b) => blueprintRank(a.name, blueprint) - blueprintRank(b.name, blueprint));
      for (const subjectSet of orderedSubjects) {
        const subject = await tx.subject.upsert({
          where: { name: subjectSet.name },
          update: {},
          create: { name: subjectSet.name, description: subjectSet.description },
        });
        await tx.examSubject.create({ data: { examId: exam.id, subjectId: subject.id } });

        for (const [question, correct, ...rest] of subjectSet.questions) {
          const choices = stableShuffle(
            [{ text: correct, isCorrect: true }, ...rest.slice(0, 3).map((text) => ({ text, isCorrect: false }))],
            question
          );
          const created = await tx.question.create({
            data: { question, explanation: rest[3], subjectId: subject.id, choices: { create: choices } },
          });
          await tx.examQuestion.create({ data: { examId: exam.id, questionId: created.id, order: order++ } });
        }
      }

      console.log(`✅ สร้างชุด "${exam.title}" (id ${exam.id}) รวม ${order - 1} ข้อ`);
    },
    { timeout: 120_000 }
  );
}

export async function seedPoliceExams(prisma: PrismaClient) {
  for (const set of policeExamSets) {
    await seedExamSet(prisma, set);
  }
}
