"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "next-intl";
import { CalendarOutlined, DownOutlined, LeftOutlined, RightOutlined } from "@ant-design/icons";

/**
 * ช่องเลือกวัน (และเวลา) แบบปฏิทินของเว็บเอง ใช้แทน input type="date" / "datetime-local" ของเบราว์เซอร์
 * - ค่าเป็นข้อความรูปแบบเดียวกับ input เดิม: "YYYY-MM-DD" หรือ "YYYY-MM-DDTHH:mm" (withTime) ว่าง = ยังไม่เลือก
 * - แสดงในช่องแบบ "7 ก.ค. 69" (ปี พ.ศ. 2 หลัก) ปฏิทินใช้ชื่อวันย่อ อา จ อ พ พฤ ศ ส
 * - หน้าต่างปฏิทินวาดผ่าน portal (position: fixed) ไม่ถูกกล่องที่ overflow hidden/scroll ตัด
 */

type Props = {
  value: string;
  onChange: (value: string) => void;
  withTime?: boolean;
  /** "YYYY-MM-DD" วันก่อนหน้านี้กดไม่ได้ */
  min?: string;
  /** "YYYY-MM-DD" วันหลังจากนี้กดไม่ได้ */
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  title?: string;
};

const WEEKDAYS = { th: ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"], en: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] };
const PANEL_WIDTH = 300;

const pad = (value: number) => String(value).padStart(2, "0");
const dayKey = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;
const todayKey = () => {
  const now = new Date();
  return dayKey(now.getFullYear(), now.getMonth(), now.getDate());
};

function parse(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]), hour: Number(match[4] ?? 0), minute: Number(match[5] ?? 0) };
}

export function DatePicker({ value, onChange, withTime = false, min, max, placeholder, disabled, className = "", title, ...rest }: Props) {
  const locale = useLocale() === "en" ? "en" : "th";
  const intl = locale === "th" ? "th-TH" : "en-GB";
  const selected = parse(value);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"days" | "months">("days");
  const [cursor, setCursor] = useState(() => {
    const base = selected ?? parse(todayKey())!;
    return { year: base.year, month: base.month };
  });
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const yearLabel = (year: number) => (locale === "th" ? year + 543 : year);
  const monthName = (month: number, style: "long" | "short" = "long") => new Date(2000, month, 1).toLocaleDateString(intl, { month: style });

  function openPanel() {
    const base = parse(value) ?? parse(todayKey())!;
    setCursor({ year: base.year, month: base.month });
    setView("days");
    setOpen(true);
  }

  // วางหน้าต่างใต้ช่อง (ถ้าล้นจอล่างให้ขึ้นด้านบน) และตามตำแหน่งเมื่อเลื่อนหน้า
  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const height = panelRef.current?.offsetHeight ?? 380;
      const below = rect.bottom + 8;
      const top = below + height > window.innerHeight && rect.top - height - 8 > 0 ? rect.top - height - 8 : below;
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - PANEL_WIDTH - 8);
      setPosition({ top, left });
    }
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, view]);

  // ปิดเมื่อคลิกนอกหน้าต่างหรือกด Esc
  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        // ปิดแค่ปฏิทิน ไม่ให้ Esc ไปปิดหน้าต่าง (modal) ที่ครอบอยู่ด้วย
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const time = selected && withTime ? `${pad(selected.hour)}:${pad(selected.minute)}` : "09:00";
  const emit = (key: string, hhmm = time) => onChange(withTime ? `${key}T${hhmm}` : key);

  function pickDay(day: number) {
    emit(dayKey(cursor.year, cursor.month, day));
    if (!withTime) setOpen(false);
  }

  function setTime(part: "hour" | "minute", next: number) {
    const base = selected ?? parse(todayKey())!;
    const hour = part === "hour" ? next : base.hour;
    const minute = part === "minute" ? next : base.minute;
    emit(dayKey(base.year, base.month, base.day), `${pad(hour)}:${pad(minute)}`);
  }

  const shiftMonth = (delta: number) => setCursor(({ year, month }) => {
    const date = new Date(year, month + delta, 1);
    return { year: date.getFullYear(), month: date.getMonth() };
  });

  const isDisabled = (key: string) => (min !== undefined && key < min) || (max !== undefined && key > max);
  const display = selected
    ? new Date(selected.year, selected.month, selected.day).toLocaleDateString(intl, { day: "numeric", month: "short", year: "2-digit" }) + (withTime ? `, ${pad(selected.hour)}:${pad(selected.minute)} ${locale === "th" ? "น." : ""}`.trimEnd() : "")
    : placeholder ?? "";

  const firstWeekday = new Date(cursor.year, cursor.month, 1).getDay();
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const today = todayKey();
  const navButton = "grid size-8 place-items-center rounded-full text-[var(--muted)] font-medium transition hover:bg-[var(--surface-soft)] hover:text-[var(--foreground)]";
  const timeSelect = "rounded-lg border border-[var(--border)] bg-[var(--input-background)] px-2 py-1.5 text-sm tabular-nums text-[var(--foreground)] outline-none focus:border-[var(--primary-bright)]";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        title={title}
        aria-label={rest["aria-label"]}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPanel())}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--input-background)] px-3 py-2 text-left text-sm outline-none transition focus:border-[var(--primary-bright)] disabled:opacity-60 ${open ? "border-[var(--primary-bright)]" : ""} ${className}`}
      >
        <span className={`truncate tabular-nums ${selected ? "text-[var(--foreground)]" : "text-[var(--muted)] font-medium"}`}>{display || " "}</span>
        <CalendarOutlined className="shrink-0 text-[var(--muted)] font-medium" />
      </button>

      {open && typeof document !== "undefined" ? createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-label={rest["aria-label"]}
          style={{ top: position?.top ?? -9999, left: position?.left ?? -9999, width: PANEL_WIDTH }}
          className="fixed z-[100] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-[var(--foreground)] shadow-[0_18px_40px_rgba(0,0,0,0.25)]"
        >
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => setView(view === "days" ? "months" : "days")} className="flex items-center gap-2 rounded-lg px-1 py-1 text-base font-bold transition hover:text-[var(--primary-bright)]">
              {view === "days" ? `${monthName(cursor.month)} ${yearLabel(cursor.year)}` : yearLabel(cursor.year)}
              <DownOutlined className={`text-xs transition ${view === "months" ? "rotate-180" : ""}`} />
            </button>
            <div className="flex gap-1">
              <button type="button" aria-label="previous" className={navButton} onClick={() => (view === "days" ? shiftMonth(-1) : setCursor((current) => ({ ...current, year: current.year - 1 })))}><LeftOutlined /></button>
              <button type="button" aria-label="next" className={navButton} onClick={() => (view === "days" ? shiftMonth(1) : setCursor((current) => ({ ...current, year: current.year + 1 })))}><RightOutlined /></button>
            </div>
          </div>

          {view === "months" ? (
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 12 }, (_, month) => (
                <button
                  key={month}
                  type="button"
                  onClick={() => { setCursor((current) => ({ ...current, month })); setView("days"); }}
                  className={`rounded-xl py-2.5 text-sm transition ${month === cursor.month ? "bg-[var(--primary)] font-semibold text-white" : "hover:bg-[var(--surface-soft)]"}`}
                >
                  {monthName(month, "short")}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-y-1 text-center">
              {WEEKDAYS[locale].map((name) => <span key={name} className="pb-2 text-xs text-[var(--muted)] font-medium">{name}</span>)}
              {Array.from({ length: firstWeekday }, (_, index) => <span key={`blank-${index}`} />)}
              {Array.from({ length: daysInMonth }, (_, index) => {
                const day = index + 1;
                const key = dayKey(cursor.year, cursor.month, day);
                const isSelected = !!selected && key === dayKey(selected.year, selected.month, selected.day);
                const off = isDisabled(key);
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={off}
                    onClick={() => pickDay(day)}
                    aria-pressed={isSelected}
                    aria-current={key === today ? "date" : undefined}
                    className={`mx-auto grid size-9 place-items-center rounded-full text-sm tabular-nums transition ${
                      isSelected
                        ? "bg-[var(--primary)] font-semibold text-white"
                        : off
                          ? "cursor-not-allowed text-[var(--muted)] font-medium opacity-50"
                          : `hover:bg-[var(--surface-soft)] ${key === today ? "border border-[var(--muted)]" : ""}`
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          )}

          {withTime ? (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-sm">
              <span className="text-[var(--muted)] font-medium">{locale === "th" ? "เวลา" : "Time"}</span>
              <div className="flex items-center gap-1.5">
                <select aria-label={locale === "th" ? "ชั่วโมง" : "Hour"} className={timeSelect} value={selected?.hour ?? 9} onChange={(event) => setTime("hour", Number(event.target.value))}>
                  {Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{pad(hour)}</option>)}
                </select>
                <span>:</span>
                <select aria-label={locale === "th" ? "นาที" : "Minute"} className={timeSelect} value={selected?.minute ?? 0} onChange={(event) => setTime("minute", Number(event.target.value))}>
                  {Array.from({ length: 12 }, (_, index) => index * 5).concat(selected && selected.minute % 5 ? [selected.minute] : []).sort((a, b) => a - b).map((minute) => <option key={minute} value={minute}>{pad(minute)}</option>)}
                </select>
                <button type="button" onClick={() => setOpen(false)} className="ml-1 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[var(--primary-bright)]">{locale === "th" ? "ตกลง" : "Done"}</button>
              </div>
            </div>
          ) : value ? (
            <div className="mt-3 flex justify-end border-t border-[var(--border)] pt-3">
              <button type="button" onClick={() => { onChange(""); setOpen(false); }} className="text-xs font-semibold text-[var(--muted)] transition hover:text-[var(--foreground)]">{locale === "th" ? "ล้างวันที่" : "Clear"}</button>
            </div>
          ) : null}
        </div>,
        document.body,
      ) : null}
    </>
  );
}
