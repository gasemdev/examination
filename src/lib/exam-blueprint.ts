// โครงสร้างข้อสอบนายสิบตำรวจ 150 ข้อ: จำนวนข้อต่อวิชาและลำดับวิชา แยกตามสาย
// ใช้ทั้งตอนนำเข้าชุดข้อสอบ (ทุกชุดต้องตรงตามโครงสร้างของสาย) และตอนสุ่มข้อสอบเสมือนจริง
// ชื่อวิชาต้องตรงกับ Subject.name ในฐานข้อมูล

import type { ExamTrack } from "@/modules/dashboard/types/dashboard.types";

type Blueprint = readonly { subject: string; count: number }[];

/** สายอำนวยการ / สายพิสูจน์หลักฐาน */
export const EXAM_BLUEPRINT = [
  { subject: "ความสามารถทั่วไป", count: 20 },
  { subject: "ภาษาไทย", count: 20 },
  { subject: "คอมพิวเตอร์", count: 40 },
  { subject: "งานสารบรรณและลักษณะที่ 54", count: 30 },
  { subject: "กฎหมาย", count: 25 },
  { subject: "ภาษาอังกฤษ", count: 15 },
] as const satisfies Blueprint;

/** สายปราบปราม (นักเรียนนายสิบตำรวจ นสต.): ไม่มีงานสารบรรณ มีวิชาสังคมแทน ภาษาอังกฤษและความสามารถทั่วไปมากขึ้น */
export const OPERATIONS_BLUEPRINT = [
  { subject: "ความสามารถทั่วไป", count: 30 },
  { subject: "ภาษาไทย", count: 25 },
  { subject: "คอมพิวเตอร์", count: 25 },
  { subject: "สังคม วัฒนธรรม จริยธรรม และอาเซียน", count: 20 },
  { subject: "กฎหมาย", count: 20 },
  { subject: "ภาษาอังกฤษ", count: 30 },
] as const satisfies Blueprint;

const BLUEPRINTS: Record<ExamTrack, Blueprint> = { ADMINISTRATION: EXAM_BLUEPRINT, FORENSIC: EXAM_BLUEPRINT, OPERATIONS: OPERATIONS_BLUEPRINT };

/** โครงสร้างข้อสอบของสาย */
export const blueprintFor = (track: ExamTrack): Blueprint => BLUEPRINTS[track];

/** วิชาทั้งหมดของทุกสาย เรียงตามลำดับที่แสดง (ใช้เรียงวิชาในกราฟ) */
const ALL_SUBJECTS = [...new Set([...EXAM_BLUEPRINT, ...OPERATIONS_BLUEPRINT].map((item) => item.subject))];

export const EXAM_BLUEPRINT_TOTAL = EXAM_BLUEPRINT.reduce((total, item) => total + item.count, 0);

/** ลำดับของวิชาตามโครงสร้าง (วิชาที่ไม่อยู่ในโครงสร้างของสายใดเลยไปอยู่ท้าย) */
export function blueprintRank(subjectName: string, blueprint?: Blueprint) {
  const names = blueprint ? blueprint.map((item) => item.subject) : ALL_SUBJECTS;
  const index = names.indexOf(subjectName);
  return index === -1 ? names.length : index;
}

/**
 * แบ่งจำนวนข้อ total ให้แต่ละวิชาตามสัดส่วนของโครงสร้าง 150 ข้อ (วิธีเศษเหลือมากสุด)
 * เช่น 30 ข้อ → 4/4/8/6/5/3, 10 ข้อ → 1/1/3/2/2/1 รวมได้ total พอดีเสมอ
 */
export function blueprintCounts(total: number, blueprint: Blueprint = EXAM_BLUEPRINT): { subject: string; count: number }[] {
  const blueprintTotal = blueprint.reduce((sum, item) => sum + item.count, 0);
  const shares = blueprint.map((item, index) => {
    const exact = (total * item.count) / blueprintTotal;
    return { subject: item.subject, count: Math.floor(exact), remainder: exact - Math.floor(exact), index };
  });
  let left = total - shares.reduce((sum, item) => sum + item.count, 0);
  // ข้อที่เหลือให้วิชาที่มีเศษมากที่สุดก่อน (เท่ากันให้วิชาที่มาก่อนในโครงสร้าง)
  for (const item of [...shares].sort((a, b) => b.remainder - a.remainder || a.index - b.index)) {
    if (left <= 0) break;
    item.count += 1;
    left -= 1;
  }
  return shares.map(({ subject, count }) => ({ subject, count }));
}
