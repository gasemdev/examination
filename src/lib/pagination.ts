/** จำนวนรายการต่อหน้าของทุกรายการที่แบ่งหน้า (API และหน้าเว็บใช้ค่าเดียวกัน) */
export const PAGE_SIZE = 10;

/** ผลลัพธ์แบบแบ่งหน้าที่ API ส่งกลับ */
export type Paged<T> = { total: number; page: number; pageSize: number; items: T[] };

/** หน้าที่ขอจาก ?page= (null = ไม่ได้ขอแบ่งหน้า ให้ส่งทั้งหมด ใช้กับ dropdown/ตัวเลือก) */
export function requestedPage(params: URLSearchParams): number | null {
  if (!params.has("page")) return null;
  return Math.max(1, Math.floor(Number(params.get("page"))) || 1);
}

/**
 * หน้าที่ใช้จริงและช่วงที่ต้องดึง เมื่อรู้จำนวนทั้งหมดแล้ว
 * หน้าที่ขอเกินหน้าสุดท้าย (เช่น เพิ่งลบรายการสุดท้ายของหน้านั้น) ให้ใช้หน้าสุดท้ายแทน
 */
export function pageWindow(requested: number, total: number, pageSize = PAGE_SIZE) {
  const page = Math.min(requested, Math.max(1, Math.ceil(total / pageSize)));
  return { page, skip: (page - 1) * pageSize, take: pageSize };
}

export function paged<T>(items: T[], total: number, page: number, pageSize = PAGE_SIZE): Paged<T> {
  return { total, page, pageSize, items };
}

/** แบ่งหน้ารายการที่อยู่ในหน่วยความจำแล้ว (เช่น รายการที่ต้องคำนวณทั้งชุดก่อน) */
export function pageOf<T>(all: T[], requested: number, pageSize = PAGE_SIZE): Paged<T> {
  const { page, skip, take } = pageWindow(requested, all.length, pageSize);
  return paged(all.slice(skip, skip + take), all.length, page, pageSize);
}
