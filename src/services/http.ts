/** error จาก API ที่มี status code ให้หน้าจอเลือกข้อความแปลตามภาษาเองได้ */
export class HttpError extends Error {
  /** code: รหัสข้อผิดพลาดจากเซิร์ฟเวอร์ (ถ้ามี) เช่น "pending" / "rejected" */
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

/** event ที่ยิงเมื่อ API ตอบ 401 (session หมดอายุ/ถูกยกเลิก) AuthProvider ฟังแล้วล้างผู้ใช้ → PortalGuard พาไปหน้าเข้าสู่ระบบ */
export const SESSION_EXPIRED_EVENT = "examio:session-expired";

export async function http<T>(input: RequestInfo | URL, init: RequestInit = {}): Promise<T> {
  const response = await fetch(input, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...init.headers,
    },
  });

  if (!response.ok) {
    // ไม่นับ API ของการเข้าสู่ระบบเอง (รหัสผิด / ยังไม่ล็อกอินตอนเปิดหน้า)
    if (response.status === 401 && typeof window !== "undefined" && !String(input).startsWith("/api/auth/")) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    const body = (await response.json().catch(() => null)) as { message?: string; code?: string } | null;
    throw new HttpError(body?.message ?? "Request failed", response.status, body?.code);
  }

  return response.json() as Promise<T>;
}
