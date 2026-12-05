"use client";

import { useEffect, useRef, useState } from "react";

export function useExamTimer(
  startedAt: string | undefined,
  durationMinutes: number | null | undefined,
  onExpire?: () => void
) {
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  });

  useEffect(() => {
    if (!startedAt || !durationMinutes) {
      return;
    }

    let expiredFired = false;
    const updateRemainingTime = () => {
      const durationSeconds = durationMinutes * 60;
      const elapsedSeconds = Math.floor(
        (Date.now() - new Date(startedAt).getTime()) / 1000
      );

      const remaining = Math.max(durationSeconds - elapsedSeconds, 0);
      setRemainingSeconds(remaining);

      // เรียก onExpire ครั้งเดียวเมื่อเวลาหมด
      if (remaining === 0 && !expiredFired) {
        expiredFired = true;
        onExpireRef.current?.();
      }
    };

    updateRemainingTime();
    const intervalId = window.setInterval(updateRemainingTime, 1000);

    return () => window.clearInterval(intervalId);
  }, [durationMinutes, startedAt]);

  return {
    remainingSeconds,
    isExpired: remainingSeconds === 0,
  };
}