"use client";

import { useRef, useState, type ReactNode } from "react";
import { LeftOutlined, RightOutlined } from "@ant-design/icons";
import { useTranslations } from "next-intl";

import type { Paged } from "@/lib/pagination";

/** เลขหน้าที่แสดง: หน้าแรก หน้าสุดท้าย และรอบ ๆ หน้าปัจจุบัน ส่วนที่ข้ามแสดงเป็น "…" */
function pageItems(page: number, pageCount: number): (number | "gap")[] {
  const pages = new Set([1, pageCount, page - 1, page, page + 1].filter((value) => value >= 1 && value <= pageCount));
  // ใกล้หัวหรือท้าย: แสดงเพิ่มให้แถบยาวคงที่ ไม่กระโดด
  if (page <= 3) [2, 3, 4].forEach((value) => value <= pageCount && pages.add(value));
  if (page >= pageCount - 2) [pageCount - 3, pageCount - 2, pageCount - 1].forEach((value) => value >= 1 && pages.add(value));

  const sorted = [...pages].sort((a, b) => a - b);
  return sorted.flatMap((value, index) => (index > 0 && value - sorted[index - 1] > 1 ? ["gap" as const, value] : [value]));
}

const buttonClass = "grid h-9 min-w-9 place-items-center rounded-lg border px-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40";

/** แถบเปลี่ยนหน้ากลาง: ← 1 … 4 5 6 … 30 → */
export function Pagination({ page, pageCount, onChange }: { page: number; pageCount: number; onChange: (page: number) => void }) {
  const t = useTranslations("common");
  if (pageCount <= 1) return null;

  return (
    <nav aria-label={t("pagination")} className="flex flex-wrap items-center gap-1.5">
      <button type="button" aria-label={t("previousPage")} className={`${buttonClass} border-[var(--border)] text-[var(--muted)] font-medium hover:border-[var(--primary-bright)] hover:text-[var(--foreground)]`} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <LeftOutlined />
      </button>
      {pageItems(page, pageCount).map((item, index) => item === "gap" ? (
        <span key={`gap-${index}`} className="px-1 text-[var(--muted)] font-medium">…</span>
      ) : (
        <button
          key={item}
          type="button"
          aria-current={item === page ? "page" : undefined}
          onClick={() => onChange(item)}
          className={`${buttonClass} ${item === page ? "border-transparent bg-[var(--primary)] text-white" : "border-[var(--border)] text-[var(--muted)] font-medium hover:border-[var(--primary-bright)] hover:text-[var(--foreground)]"}`}
        >
          {item}
        </button>
      ))}
      <button type="button" aria-label={t("nextPage")} className={`${buttonClass} border-[var(--border)] text-[var(--muted)] font-medium hover:border-[var(--primary-bright)] hover:text-[var(--foreground)]`} disabled={page >= pageCount} onClick={() => onChange(page + 1)}>
        <RightOutlined />
      </button>
    </nav>
  );
}

type PageInfo = Pick<Paged<unknown>, "total" | "page" | "pageSize">;

/**
 * แถบท้ายรายการกลาง: "แสดง 1–10 จาก 35 รายการ" + แถบเปลี่ยนหน้า (ซ่อนแถบเมื่อมีหน้าเดียว)
 * summary: ข้อความช่วงที่แสดงแบบเฉพาะของรายการนั้น (ไม่ส่ง = ข้อความกลาง)
 */
export function ListPagination({ data, onChange, summary }: { data: PageInfo; onChange: (page: number) => void; summary?: (range: { from: number; to: number; total: number }) => ReactNode }) {
  const t = useTranslations("common");
  if (data.total === 0) return null;
  const range = { from: (data.page - 1) * data.pageSize + 1, to: Math.min(data.page * data.pageSize, data.total), total: data.total };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--muted)] font-medium">
      <span>{summary ? summary(range) : t("range", range)}</span>
      <Pagination page={data.page} pageCount={Math.max(1, Math.ceil(data.total / data.pageSize))} onChange={onChange} />
    </div>
  );
}

/**
 * state หน้าปัจจุบันของรายการ: เปลี่ยนหน้าแล้วเลื่อนขึ้นไปหัวรายการ (ผูก listRef กับกล่องรายการ)
 * resetKey: ค่าตัวกรอง/คำค้น เมื่อเปลี่ยนจะกลับไปหน้า 1
 */
export function usePageState<T extends HTMLElement = HTMLDivElement>(resetKey: unknown = null) {
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const listRef = useRef<T>(null);
  const page = Object.is(state.key, resetKey) ? state.page : 1;

  function goToPage(next: number) {
    setState({ key: resetKey, page: next });
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return { page, goToPage, listRef };
}
