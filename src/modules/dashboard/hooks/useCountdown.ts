"use client";

import { useEffect, useState } from "react";

export type CountdownParts = { days: number; hours: number; minutes: number; seconds: number; passed: boolean };

function partsUntil(target: number): CountdownParts {
  const total = Math.max(0, Math.floor((target - Date.now()) / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    passed: total === 0,
  };
}

/**
 * นับถอยหลังถึงเวลา targetIso อัปเดตทุกวินาที
 * คืน null จนกว่าจะคำนวณฝั่ง browser (กันค่าเซิร์ฟเวอร์กับ browser ไม่ตรงกันตอน hydrate)
 * targetIso = null (ยังโหลดวันสอบไม่เสร็จ) คืน null
 */
export function useCountdown(targetIso: string | null): CountdownParts | null {
  const [parts, setParts] = useState<CountdownParts | null>(null);

  useEffect(() => {
    if (targetIso === null) return;
    const target = new Date(targetIso).getTime();
    const tick = () => setParts(partsUntil(target));
    const first = window.setTimeout(tick, 0);
    const intervalId = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(intervalId);
    };
  }, [targetIso]);

  return parts;
}

/** วันสอบตามภาษา (ไทยใช้ พ.ศ. อัตโนมัติ) */
export function formatExamDate(targetIso: string, locale: string) {
  return new Date(targetIso).toLocaleDateString(locale === "th" ? "th-TH" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  });
}

/** วันสอบแบบย่อ เช่น “29 พ.ย. 2569” / “29 Nov 2026” */
export function formatExamDateShort(targetIso: string, locale: string) {
  return new Date(targetIso).toLocaleDateString(locale === "th" ? "th-TH" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  });
}
