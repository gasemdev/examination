"use client";

import { useParams } from "next/navigation";
import { Typography } from "antd";
import { useTranslations } from "next-intl";

import { ExamSessionScreen } from "@/modules/exam/components/ExamSessionScreen";
import { PageErrorState, PageLoadingState } from "@/components/ui/PageState";
import { useExam } from "@/modules/exam/hooks/useExam";

const { Text } = Typography;

export function ExamScreen() {
  const t = useTranslations("exam");
  const params = useParams();
  const { attempt, loading } = useExam(Number(params.id));

  if (loading) {
    return <PageLoadingState>{t("loading")}</PageLoadingState>;
  }

  if (!attempt || attempt.exam.questions.length === 0) {
    return <PageErrorState><Text type="danger">{t("notFound")}</Text></PageErrorState>;
  }

  // ทั้งสอบจริงและฝึกซ้อมใช้หน้าจอเดียวกัน ต่างกันที่ attempt.mode (จับเวลา/ไม่จับเวลา)
  return <ExamSessionScreen attempt={attempt} />;
}
