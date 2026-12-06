"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircleFilled, CloseCircleFilled, InfoCircleFilled } from "@ant-design/icons";

/**
 * การแจ้งเตือนกลางของทั้งแอป (toast)
 * ใช้: const toast = useToast(); toast.success("บันทึกแล้ว"); toast.error("..."); toast.info("...")
 * ToastProvider ครอบไว้ที่ app/[lang]/layout.tsx แล้ว
 */

type ToastType = "success" | "error" | "info";
type ToastItem = { id: number; type: ToastType; message: string };
type ToastApi = Record<ToastType, (message: string) => void>;

const ToastContext = createContext<ToastApi | null>(null);

const DURATION_MS = 3500;
const MAX_VISIBLE = 4;

const styles: Record<ToastType, { icon: ReactNode; className: string }> = {
  success: { icon: <CheckCircleFilled />, className: "text-[var(--success)]" },
  error: { icon: <CloseCircleFilled />, className: "text-[var(--danger)]" },
  info: { icon: <InfoCircleFilled />, className: "text-[var(--primary-bright)]" },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => setItems((current) => current.filter((item) => item.id !== id)), []);

  const show = useCallback((type: ToastType, message: string) => {
    const id = ++nextId.current;
    setItems((current) => [...current, { id, type, message }].slice(-MAX_VISIBLE));
    setTimeout(() => dismiss(id), type === "error" ? DURATION_MS * 1.5 : DURATION_MS);
  }, [dismiss]);

  const api = useMemo<ToastApi>(() => ({
    success: (message) => show("success", message),
    error: (message) => show("error", message),
    info: (message) => show("info", message),
  }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* z-[60] ให้อยู่เหนือหน้าต่าง modal (z-50) */}
      <div className="pointer-events-none fixed right-4 top-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col items-end gap-2" aria-live="polite">
        {items.map((item) => (
          <div
            key={item.id}
            role={item.type === "error" ? "alert" : "status"}
            className="toast-enter pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-3 text-sm text-[var(--foreground)] shadow-[0_16px_40px_rgba(0,0,0,0.35)]"
          >
            <span className={`mt-0.5 ${styles[item.type].className}`}>{styles[item.type].icon}</span>
            <p className="flex-1">{item.message}</p>
            <button type="button" onClick={() => dismiss(item.id)} aria-label="close" className="text-[var(--muted)] font-medium hover:text-[var(--foreground)]">✕</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
