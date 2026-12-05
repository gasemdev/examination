// โครงสร้างข้อสอบนายสิบตำรวจ 150 ข้อ: จำนวนข้อต่อวิชาและลำดับวิชา
// ใช้ทั้งตอนนำเข้าชุดข้อสอบ (ทุกชุดต้องตรงตามนี้) และตอนสุ่มข้อสอบเสมือนจริง
// ชื่อวิชาต้องตรงกับ Subject.name ในฐานข้อมูล

export const EXAM_BLUEPRINT = [
  { subject: "ความสามารถทั่วไป", count: 20 },
  { subject: "ภาษาไทย", count: 20 },
  { subject: "คอมพิวเตอร์", count: 40 },
  { subject: "งานสารบรรณและลักษณะที่ 54", count: 30 },
  { subject: "กฎหมาย", count: 25 },
  { subject: "ภาษาอังกฤษ", count: 15 },
] as const;

export const EXAM_BLUEPRINT_TOTAL = EXAM_BLUEPRINT.reduce((total, item) => total + item.count, 0);

/** ลำดับของวิชาตามโครงสร้าง (วิชาที่ไม่อยู่ในโครงสร้างไปอยู่ท้าย) */
export function blueprintRank(subjectName: string) {
  const index = EXAM_BLUEPRINT.findIndex((item) => item.subject === subjectName);
  return index === -1 ? EXAM_BLUEPRINT.length : index;
}

/**
 * แบ่งจำนวนข้อ total ให้แต่ละวิชาตามสัดส่วนของโครงสร้าง 150 ข้อ (วิธีเศษเหลือมากสุด)
 * เช่น 30 ข้อ → 4/4/8/6/5/3, 10 ข้อ → 1/1/3/2/2/1 รวมได้ total พอดีเสมอ
 */
export function blueprintCounts(total: number): { subject: string; count: number }[] {
  const shares = EXAM_BLUEPRINT.map((item, index) => {
    const exact = (total * item.count) / EXAM_BLUEPRINT_TOTAL;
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
