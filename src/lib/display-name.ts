/** ชื่อที่แสดงตามภาษา: EN ใช้ nameEn ถ้ามี ไม่งั้นใช้ name (ภาษาไทย) */
export function localizedName(user: { name?: string | null; nameEn?: string | null }, locale: string): string | null {
  return (locale === "en" && user.nameEn) || user.name || null;
}
