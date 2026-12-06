"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ExclamationCircleFilled, QuestionCircleFilled } from "@ant-design/icons";
import { useTranslations } from "next-intl";

/**
 * หน้าต่างยืนยันกลางของทั้งแอป (แทน window.confirm)
 * ใช้: const confirm = useConfirm();
 *      if (!(await confirm({ title: "ลบวิชา?", message: "...", tone: "danger" }))) return;
 * ConfirmProvider ครอบไว้ที่ app/[lang]/layout.tsx แล้ว
 */

export type ConfirmOptions = {
  title?: string;
  message: ReactNode;
  confirmText?: string;
  cancelText?: string;
  /** danger = การกระทำที่ย้อนกลับไม่ได้ เช่น ลบ (ปุ่มสีแดง และโฟกัสเริ่มที่ปุ่มยกเลิก) */
  tone?: "default" | "danger";
};

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;
type Pending = ConfirmOptions & { resolve: (value: boolean) => void };

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => new Promise((resolve) => {
    // เปิดซ้อนไม่ได้: อันเดิมที่ค้างอยู่ถือว่ายกเลิก
    setPending((current) => {
      current?.resolve(false);
      return { ...options, resolve };
    });
  }), []);

  const close = useCallback((value: boolean) => {
    setPending((current) => {
      current?.resolve(value);
      return null;
    });
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending ? <ConfirmDialog options={pending} onClose={close} /> : null}
    </ConfirmContext.Provider>
  );
}

function ConfirmDialog({ options, onClose }: { options: ConfirmOptions; onClose: (value: boolean) => void }) {
  const t = useTranslations("common");
  const danger = options.tone === "danger";
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // งานอันตรายให้โฟกัสปุ่มยกเลิก กด Enter พลาดจะได้ไม่ลบทันที
    (danger ? cancelRef : confirmRef).current?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose(false);
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [danger, onClose]);

  return (
    // z-[55]: เหนือหน้าต่างฟอร์ม (z-50) แต่ใต้ toast (z-[60])
    <div className="fixed inset-0 z-[55] grid place-items-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(false); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message" className="app-panel pop-in w-full max-w-md p-6">
        <div className="flex gap-4">
          <span className={`text-2xl ${danger ? "text-[var(--danger)]" : "text-[var(--primary-bright)]"}`}>{danger ? <ExclamationCircleFilled /> : <QuestionCircleFilled />}</span>
          <div className="min-w-0 flex-1">
            <h2 id="confirm-title" className="text-lg font-bold">{options.title ?? t("confirmTitle")}</h2>
            <div id="confirm-message" className="mt-2 text-sm text-[var(--muted)] font-medium">{options.message}</div>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button ref={cancelRef} type="button" onClick={() => onClose(false)} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--muted)] transition hover:border-[var(--primary-bright)] hover:text-[var(--foreground)]">
            {options.cancelText ?? t("cancel")}
          </button>
          <button ref={confirmRef} type="button" onClick={() => onClose(true)} className={`rounded-xl px-4 py-2 text-sm font-bold text-white transition ${danger ? "bg-[var(--danger)] hover:opacity-90" : "bg-[var(--primary)] hover:bg-[var(--primary-bright)]"}`}>
            {options.confirmText ?? t("confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error("useConfirm must be used inside ConfirmProvider");
  return context;
}
