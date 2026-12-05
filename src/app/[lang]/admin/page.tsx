"use client";

import { PortalGuard } from "@/components/layout/PortalGuard";
import { AdminScreen } from "@/modules/admin/AdminScreen";

export default function AdminPage() {
  return <PortalGuard adminOnly><AdminScreen /></PortalGuard>;
}
