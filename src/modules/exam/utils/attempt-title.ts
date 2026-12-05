import type { useTranslations } from "next-intl";

export type AttemptTitleFields = {
  title: string;
  titleKind?: "daily" | "randomExam" | "subject" | null;
  titleSubject?: string | null;
};

/** ชื่อที่แสดงของการทำข้อสอบ ตามภาษาที่ใช้อยู่ (t ต้องเป็น useTranslations("common")) */
export function formatAttemptTitle(t: ReturnType<typeof useTranslations<"common">>, { title, titleKind, titleSubject }: AttemptTitleFields) {
  if (titleKind === "daily") return t("titleDaily");
  if (titleKind === "randomExam") return t("titleRandomExam");
  if (titleKind === "subject" && titleSubject) return t("titleSubject", { subject: titleSubject });
  return title;
}
