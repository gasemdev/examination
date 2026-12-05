"use client";

import { PortalGuard } from "@/components/layout/PortalGuard";
import { ExamReviewScreen } from "@/modules/exam/components/ExamReviewScreen";

export default function ExamReviewPage() {
  return <PortalGuard><ExamReviewScreen /></PortalGuard>;
}
