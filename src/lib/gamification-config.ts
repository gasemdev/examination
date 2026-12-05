/** ค่าคงที่และค่าเริ่มต้นของแต้ม/ภารกิจ/ยศ (ไม่มี import ฝั่งเซิร์ฟเวอร์ ใช้ในหน้าแอดมินได้) */

export const MISSION_KEYS = ["pass", "excellent", "examPass", "daily", "correct"] as const;
export type MissionKey = (typeof MISSION_KEYS)[number];

/** ยศเรียงจากต่ำไปสูง (key ใช้หาชื่อยศใน dictionary: activity.ranks.<key>) */
export const RANK_KEYS = ["cadet", "lanceCorporal", "corporal", "sergeant", "seniorSergeant", "sergeantMajor", "subLieutenant", "lieutenant", "captain", "major"] as const;
export type RankKey = (typeof RANK_KEYS)[number];

export type MissionConfig = { enabled: boolean; bonus: number; target: number };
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
    pass: { enabled: true, bonus: 30, target: 60 },
    excellent: { enabled: true, bonus: 50, target: 80 },
    examPass: { enabled: true, bonus: 100, target: 60 },
    daily: { enabled: true, bonus: 50, target: 5 },
    correct: { enabled: true, bonus: 50, target: 100 },
  },
  rankPoints: [0, 200, 500, 1000, 2000, 3500, 5500, 8000, 11000, 15000],
};

/** ภารกิจที่เป้าเป็นเปอร์เซ็นต์คะแนน (ที่เหลือเป็นจำนวนวัน / จำนวนข้อ) */
export const PERCENT_MISSIONS: readonly MissionKey[] = ["pass", "excellent", "examPass"];
