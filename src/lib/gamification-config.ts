/** ค่าคงที่และค่าเริ่มต้นของแต้ม/ภารกิจ/ยศ (ไม่มี import ฝั่งเซิร์ฟเวอร์ ใช้ในหน้าแอดมินได้) */

export const MISSION_KEYS = ["pass", "excellent", "examPass", "daily", "correct", "frequent"] as const;
export type MissionKey = (typeof MISSION_KEYS)[number];

/** ยศเรียงจากต่ำไปสูง (key ใช้หาชื่อยศใน dictionary: activity.ranks.<key>) */
export const RANK_KEYS = ["cadet", "lanceCorporal", "corporal", "sergeant", "seniorSergeant", "sergeantMajor", "subLieutenant", "lieutenant", "captain", "major"] as const;
export type RankKey = (typeof RANK_KEYS)[number];

export type MissionConfig = {
  enabled: boolean;
  bonus: number;
  target: number;
  /** ภารกิจด้านคะแนน: ต้องส่งอย่างน้อยกี่รอบในสัปดาห์ แล้วใช้คะแนนเฉลี่ยของรอบเหล่านั้นเทียบเป้า (ไม่ใส่ = ใช้ค่าเริ่มต้น) */
  rounds?: number;
};
export type GamificationConfig = {
  /** รอบที่สั้นกว่านี้ไม่ได้โบนัสคะแนนดีและไม่นับภารกิจด้านคะแนน (กันกดทำ 1–2 ข้อเพื่อเก็บโบนัส) */
  minQuestions: number;
  passPercent: number;
  passBonus: number;
  excellentPercent: number;
  excellentBonus: number;
  missions: Record<MissionKey, MissionConfig>;
  /** แต้มสะสมขั้นต่ำของยศแต่ละขั้น (ตามลำดับ RANK_KEYS ตัวแรกต้องเป็น 0 และต้องเพิ่มขึ้นเรื่อยๆ) */
  rankPoints: number[];
};

export const DEFAULT_GAMIFICATION: GamificationConfig = {
  minQuestions: 10,
  passPercent: 60,
  passBonus: 20,
  excellentPercent: 80,
  excellentBonus: 30,
  missions: {
    pass: { enabled: true, bonus: 30, target: 60, rounds: 3 },
    excellent: { enabled: true, bonus: 50, target: 80, rounds: 3 },
    examPass: { enabled: true, bonus: 100, target: 60, rounds: 1 },
    daily: { enabled: true, bonus: 50, target: 5 },
    correct: { enabled: true, bonus: 50, target: 100 },
    // สอบบ่อย: ส่งข้อสอบครบ 20 รอบต่อสัปดาห์
    frequent: { enabled: true, bonus: 50, target: 20 },
  },
  rankPoints: [0, 200, 500, 1000, 2000, 3500, 5500, 8000, 11000, 15000],
};

/** ภารกิจที่เป้าเป็นเปอร์เซ็นต์คะแนน (ที่เหลือเป็นจำนวนวัน / จำนวนข้อ) */
export const PERCENT_MISSIONS: readonly MissionKey[] = ["pass", "excellent", "examPass"];

/** จำนวนรอบขั้นต่ำของภารกิจด้านคะแนน (ค่าที่บันทึกไว้ก่อนมีช่องนี้จะไม่มี rounds ใช้ค่าเริ่มต้นแทน) */
export const missionRounds = (config: GamificationConfig, key: MissionKey) => config.missions[key].rounds ?? DEFAULT_GAMIFICATION.missions[key].rounds ?? 1;

/** แถบความคืบหน้าภารกิจ (%) ภารกิจด้านคะแนนคิดทั้งคะแนนเฉลี่ยเทียบเป้าและจำนวนรอบเทียบขั้นต่ำ (ครบทั้งสองอย่างถึงเต็ม) */
export function missionPercent(mission: { progress: number; target: number; done: boolean; rounds?: number; minRounds?: number }) {
  if (mission.done) return 100;
  const score = Math.min(1, mission.progress / mission.target);
  const rounds = mission.minRounds ? Math.min(1, (mission.rounds ?? 0) / mission.minRounds) : 1;
  return Math.round(score * rounds * 100);
}
