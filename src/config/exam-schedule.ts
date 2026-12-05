// วันสอบจริงของแต่ละสาย (เวลาประเทศไทย UTC+7)
// แอดมินตั้งได้ในแท็บกิจกรรม (เก็บใน AppSetting) ค่าในไฟล์นี้เป็นค่าเริ่มต้นตอนยังไม่ได้ตั้ง

export type ExamScheduleTrack = "ADMINISTRATION" | "FORENSIC" | "OPERATIONS";
export type ExamSchedule = Record<ExamScheduleTrack, string>;

export const EXAM_SCHEDULE_TRACKS: ExamScheduleTrack[] = ["ADMINISTRATION", "FORENSIC", "OPERATIONS"];

export const EXAM_SCHEDULE: ExamSchedule = {
  ADMINISTRATION: "2027-02-27T09:00:00+07:00",
  FORENSIC: "2027-02-27T09:00:00+07:00",
  OPERATIONS: "2027-04-16T09:00:00+07:00",
};

/** รวมสายที่วันเวลาสอบตรงกันเป็นกลุ่มเดียว เรียงตามวันสอบ (ใกล้ก่อน) ใช้กับการ์ดนับถอยหลัง */
export function groupExamSchedule(schedule: ExamSchedule) {
  const groups = new Map<number, { examAt: string; tracks: ExamScheduleTrack[] }>();
  for (const track of EXAM_SCHEDULE_TRACKS) {
    const time = new Date(schedule[track]).getTime();
    const group = groups.get(time) ?? { examAt: schedule[track], tracks: [] };
    group.tracks.push(track);
    groups.set(time, group);
  }
  return [...groups.entries()].sort(([a], [b]) => a - b).map(([, group]) => group);
}
