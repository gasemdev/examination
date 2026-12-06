"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import { useLocale, useTranslations } from "next-intl";
import { http } from "@/services/http";

/** ส่วนประกอบและ helper ที่หน้าแอดมินทุกแท็บใช้ร่วมกัน */

export const inputClass = "w-full rounded-xl border border-[var(--border)] bg-[var(--input-background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none transition focus:border-[var(--primary-bright)]";
export const primaryButton = "rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-white transition hover:bg-[var(--primary-bright)] disabled:cursor-not-allowed disabled:opacity-60";
export const ghostButton = "whitespace-nowrap rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--muted)] transition hover:border-[var(--primary-bright)] hover:text-[var(--foreground)] disabled:opacity-50";
/** ปุ่มทึบขนาดเล็ก (แบบปุ่ม "+ เพิ่ม..." แต่เล็กลง) ใช้กับอนุมัติ/ไม่อนุมัติในแถวรายการ */
export const smallSolidButton = "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold text-white transition disabled:opacity-50";
export const dangerButton = "whitespace-nowrap rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--danger)] transition hover:border-[var(--danger)] disabled:opacity-50";

export function adminApi<T>(path: string, init?: RequestInit) {
  return http<T>(`/api/admin/${path}`, init);
}

export function sendAdmin<T = unknown>(method: "POST" | "PATCH" | "DELETE", path: string, body?: unknown) {
  return adminApi<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
}

/** โหลดข้อมูลจาก /api/admin/{path} และโหลดใหม่เมื่อ path เปลี่ยนหรือเรียก reload() (path = null ไม่โหลด) */
export function useAdminData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (path === null) return;
    let cancelled = false;
    adminApi<T>(path)
      .then((result) => { if (!cancelled) { setData(result); setError(null); } })
      .catch((reason: Error) => { if (!cancelled) setError(reason.message); });
    return () => { cancelled = true; };
  }, [path, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { data, error, reload };
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="block text-xs font-semibold text-[var(--muted)]">{label}</span>
      {children}
    </label>
  );
}

export function Chip({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "primary" | "success" | "warning" | "danger" }) {
  const tones = {
    muted: "bg-[var(--surface-soft)] text-[var(--muted)] font-medium",
    primary: "bg-[rgba(102,88,232,0.18)] text-[var(--primary-bright)]",
    success: "bg-[rgba(143,227,77,0.14)] text-[var(--success)]",
    warning: "bg-[rgba(245,170,58,0.14)] text-[var(--warning)]",
    danger: "bg-[rgba(242,100,118,0.14)] text-[var(--danger)]",
  };
  return <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

/** หน้าต่างฟอร์ม: ปิดได้ด้วยปุ่ม ✕ / กด Esc / กดพื้นหลัง */
export function AdminModal({ title, onClose, children, footer, wide = false }: { title: string; onClose: () => void; children: ReactNode; footer: ReactNode; wide?: boolean }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      // หน้าต่างซ้อนกัน (เช่น ดูผลจากในหน้าต่างกิจกรรมนักเรียน): Esc ปิดเฉพาะหน้าต่างบนสุด
      const dialogs = document.querySelectorAll("[data-admin-modal]");
      if (event.key === "Escape" && dialogs[dialogs.length - 1] === dialogRef.current) onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} data-admin-modal role="dialog" aria-modal="true" aria-label={title} className={`app-panel flex max-h-[90vh] w-full flex-col ${wide ? "max-w-4xl" : "max-w-2xl"}`}>
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="close" className="text-[var(--muted)] font-medium hover:text-[var(--foreground)]">✕</button>
        </div>
        <div className="space-y-4 overflow-y-auto px-6 py-5">{children}</div>
        <div className="flex items-center justify-end gap-3 border-t border-[var(--border)] px-6 py-4">{footer}</div>
      </div>
    </div>
  );
}

/** สถานะโหลด / error / ว่าง ของตาราง */
export function TableState({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <p className={`p-8 text-center text-sm ${error ? "text-[var(--danger)]" : "text-[var(--muted)] font-medium"}`}>{children}</p>;
}

/**
 * state ของฟอร์มในหน้าต่าง: ค่าที่แก้ และสถานะกำลังบันทึก
 * submit: ตรวจข้อมูลก่อน (validationError) แล้วแจ้งผลทั้งสำเร็จและผิดพลาดด้วย toast มุมขวาบน
 */
export function useFormState<T>(initial: T) {
  const toast = useToast();
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = useCallback(<K extends keyof T>(key: K, value: T[K]) => setValues((current) => ({ ...current, [key]: value })), []);

  async function submit(action: () => Promise<unknown>, onDone: () => void, successMessage: string, validationError: string | null = null) {
    if (validationError) {
      toast.error(validationError);
      return;
    }
    setSaving(true);
    try {
      await action();
      toast.success(successMessage);
      onDone();
    } catch (reason) {
      toast.error((reason as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return { values, set, setValues, saving, submit };
}

/** งานที่กดจากรายการ (ลบ, เปิด/ปิดใช้งาน): สำเร็จหรือผิดพลาดแจ้งด้วย toast */
export function useAdminAction() {
  const toast = useToast();
  return useCallback(async (action: () => Promise<unknown>, successMessage: string, onDone: () => void) => {
    try {
      await action();
      toast.success(successMessage);
      onDone();
    } catch (reason) {
      toast.error((reason as Error).message);
    }
  }, [toast]);
}

/** ถามยืนยันก่อนลบ (หน้าต่างยืนยันกลาง แบบ danger) คืน true เมื่อผู้ใช้กดลบ */
export function useConfirmDelete() {
  const confirm = useConfirm();
  const t = useTranslations("admin");
  return useCallback((message: string) => confirm({ title: t("deleteTitle"), message, confirmText: t("delete"), tone: "danger" }), [confirm, t]);
}

export function formatDate(value: string | null, locale: string) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(locale === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(value: string | null, locale: string) {
  if (!value) return "—";
  return new Date(value).toLocaleString(locale === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
}

/** กราฟแท่งจำนวนรอบรายวัน (date = YYYY-MM-DD ตามเวลาไทย) ใช้ในภาพรวมและกิจกรรมรายคน */
export function DailyBars({ days }: { days: { date: string; count: number }[] }) {
  const locale = useLocale();
  const max = Math.max(1, ...days.map((day) => day.count));
  return (
    <div className="flex h-40 items-end gap-3">
      {days.map((day) => (
        <div key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
          <span className="text-xs font-semibold">{day.count}</span>
          <div className="w-full rounded-t-md bg-[var(--primary)]" style={{ height: `${(day.count / max) * 100}%`, minHeight: 2 }} />
          <span className="text-[13px] text-[var(--muted)] font-medium">{new Date(`${day.date}T12:00:00+07:00`).toLocaleDateString(locale === "th" ? "th-TH" : "en-GB", { weekday: "short", timeZone: "Asia/Bangkok" })}</span>
        </div>
      ))}
    </div>
  );
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** ตัวช่วยตรวจฟอร์ม: คืนข้อความ error แรกที่เจอ (แปลตามภาษา) หรือ null ถ้าผ่าน */
export function useValidator() {
  const t = useTranslations("admin");
  return {
    required: (value: string | number | null | undefined, field: string) => (String(value ?? "").trim() ? null : t("validation.required", { field })),
    email: (value: string, field: string) => (EMAIL_PATTERN.test(value.trim()) ? null : t("validation.email", { field })),
    minLength: (value: string, min: number, field: string) => (value.length >= min ? null : t("validation.minLength", { field, min })),
    positiveInt: (value: string, field: string) => (!value || (Number.isInteger(Number(value)) && Number(value) > 0) ? null : t("validation.positiveInt", { field })),
    message: (key: string, values?: Record<string, string | number>) => t(`validation.${key}`, values),
    /** คืน error แรกจากรายการ */
    first: (...checks: (string | null)[]) => checks.find((check) => check !== null) ?? null,
  };
}
