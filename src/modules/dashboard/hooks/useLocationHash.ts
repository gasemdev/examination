"use client";

import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

/** hash ของ URL ปัจจุบัน (ไม่มี #) เช่น "exams" ใช้สลับมุมมองของหน้าแรกนักเรียน */
export function useLocationHash() {
  return useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
}

/**
 * เปลี่ยน hash บนหน้าเดิม: Next.js เปลี่ยน hash ด้วย pushState ซึ่งไม่ยิง hashchange
 * จึงเปลี่ยนเองแล้วแจ้ง useLocationHash
 */
export function pushLocationHash(hash: string) {
  window.history.pushState(null, "", hash ? `#${hash}` : window.location.pathname);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}
