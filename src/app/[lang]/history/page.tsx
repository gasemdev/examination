"use client";

import { PortalGuard } from "@/components/layout/PortalGuard";
import { HistoryScreen } from "@/modules/history/HistoryScreen";

export default function HistoryPage() {
  return <PortalGuard><HistoryScreen /></PortalGuard>;
}
