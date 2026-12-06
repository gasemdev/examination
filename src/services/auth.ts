import { http } from "@/services/http";
import type { AuthUser } from "@/auth/types";
import type { ExamTrack } from "@/modules/dashboard/types/dashboard.types";

type AuthResponse = { user: AuthUser };

export function login(identifier: string, password: string) {
  return http<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  });
}

export function fetchMe() {
  return http<AuthResponse>("/api/auth/me");
}

export function logout() {
  return http<{ success: true }>("/api/auth/logout", { method: "POST" });
}

export function refresh() {
  return http<AuthResponse>("/api/auth/refresh", { method: "POST" });
}

export type RegisterInput = { name: string; nameEn?: string; email: string; username: string; password: string; examTrack: ExamTrack };

export function register(input: RegisterInput) {
  return http<{ pending: true }>("/api/auth/register", { method: "POST", body: JSON.stringify(input) });
}

/** ลิงก์เข้าสู่ระบบ / สมัครด้วย Google (เป็นการเปลี่ยนหน้า ไม่ใช่ fetch) */
export function googleLoginUrl(locale: string, next?: string | null) {
  const params = new URLSearchParams({ locale });
  if (next) params.set("next", next);
  return `/api/auth/google?${params}`;
}

export function forgotPassword(email: string, locale: string) {
  return http<{ success: true }>("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email, locale }) });
}

export function checkResetToken(token: string) {
  return http<{ valid: boolean; email: string | null }>(`/api/auth/reset-password?token=${encodeURIComponent(token)}`);
}

export function resetPassword(token: string, password: string) {
  return http<AuthResponse | { pending: true }>("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) });
}

/** ตั้ง/เปลี่ยนรหัสผ่านของตัวเอง (บัญชีจาก Google ที่ยังไม่มีรหัสผ่านไม่ต้องส่ง currentPassword) */
export function changePassword(currentPassword: string, newPassword: string) {
  return http<AuthResponse>("/api/auth/password", { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) });
}

/** เข้าใช้ด้วยบัญชีนักเรียนทดลอง */
export function demoLogin(examTrack?: ExamTrack) {
  return http<AuthResponse>("/api/auth/demo", { method: "POST", body: JSON.stringify({ examTrack }) });
}

export type DemoUpgradeInput = { name: string; nameEn?: string; email: string; password: string };

/** บัญชีทดลองขอสมัครเป็นนักเรียนจริง (เก็บผลสอบเดิม รอแอดมินอนุมัติ) */
export function requestDemoUpgrade(input: DemoUpgradeInput) {
  return http<AuthResponse>("/api/auth/demo/upgrade", { method: "POST", body: JSON.stringify(input) });
}
