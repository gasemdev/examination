"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";

import { EXAM_TRACKS } from "@/lib/exam-tracks";
import type { ExamTrack } from "@/modules/dashboard/types/dashboard.types";

const TRACK_ICONS: Record<ExamTrack, string> = { ADMINISTRATION: "🛡️", FORENSIC: "🔬", OPERATIONS: "⚔️" };

/** ปุ่มเลือกสายที่จะสอบ 3 สาย (ใช้ในฟอร์มสมัครและหน้าต่างเริ่มทดลองใช้งาน) */
export function TrackChoiceGrid({ value, onChange, disabled }: { value: ExamTrack | null; onChange: (track: ExamTrack) => void; disabled?: boolean }) {
  const t = useTranslations("landing");
  return (
    <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
      {EXAM_TRACKS.map((track) => {
        const active = value === track;
        return (
          <button
            key={track} type="button" role="radio" aria-checked={active} disabled={disabled} onClick={() => onChange(track)}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition disabled:opacity-60 sm:flex-col sm:items-center sm:text-center ${active ? "border-transparent bg-[var(--primary)] text-white" : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--primary-bright)]"}`}
          >
            <span className="text-lg leading-none">{TRACK_ICONS[track]}</span>
            <span>{t(`tracks.${track}`)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** หน้าต่างเลือกสายก่อนเริ่มทดลองใช้งาน: เลือกแล้วสร้างบัญชีทดลองที่เห็นเฉพาะข้อสอบของสายนั้น */
export function DemoTrackDialog({ onPick, onClose, busy, error }: { onPick: (track: ExamTrack) => void; onClose: () => void; busy: boolean; error?: string }) {
  const t = useTranslations("login");
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={() => { if (!busy) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="demo-track-title" className="app-panel w-full max-w-lg p-5 text-left md:p-6" onClick={(event) => event.stopPropagation()}>
        <h2 id="demo-track-title" className="text-base font-bold">🎯 {t("demoTrackTitle")}</h2>
        <p className="mt-1 text-xs text-[var(--muted)] font-medium">{t("demoTrackHint")}</p>
        <div className="mt-4"><TrackChoiceGrid value={null} onChange={onPick} disabled={busy} /></div>
        {busy ? <p className="mt-3 text-center text-xs text-[var(--muted)] font-medium">{t("demoStarting")}</p> : null}
        {error ? <p role="alert" className="mt-3 text-center text-xs text-[var(--danger)]">{error}</p> : null}
        <button type="button" onClick={onClose} disabled={busy} className="mt-4 w-full rounded-lg border border-[var(--border)] px-3 py-2.5 text-xs font-semibold text-[var(--muted)] transition hover:text-[var(--foreground)] disabled:opacity-60">{t("cancel")}</button>
      </div>
    </div>
  );
}
