import { randomBytes } from "node:crypto";

/**
 * เข้าสู่ระบบ / สมัครด้วย Google (OAuth 2.0 authorization code)
 * ต้องตั้งค่า GOOGLE_CLIENT_ID และ GOOGLE_CLIENT_SECRET ใน .env
 * redirect URI ที่ต้องลงทะเบียนใน Google Cloud Console: {APP_URL}/api/auth/google/callback
 * (APP_URL ไม่ตั้งก็ได้ จะใช้ origin ของ request แทน: ตั้งไว้เมื่ออยู่หลัง proxy)
 */

export const GOOGLE_STATE_COOKIE = "examio_google_state";

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function appOrigin(request: Request) {
  return (process.env.APP_URL || new URL(request.url).origin).replace(/\/$/, "");
}

export const googleRedirectUri = (request: Request) => `${appOrigin(request)}/api/auth/google/callback`;

/**
 * state ที่เก็บใน cookie ระหว่างไป Google: กัน CSRF และจำภาษา/หน้าที่จะกลับไป
 * upgrade = บัญชีทดลองที่เข้าอยู่ขอสมัครเป็นนักเรียนจริงด้วยบัญชี Google นี้
 */
export type GoogleState = { state: string; locale: string; next: string | null; upgrade?: boolean };

export function newGoogleState(locale: string, next: string | null, upgrade = false): GoogleState {
  return { state: randomBytes(16).toString("hex"), locale, next, ...(upgrade ? { upgrade: true } : {}) };
}

export function googleAuthUrl(request: Request, state: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: googleRedirectUri(request),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export type GoogleProfile = { sub: string; email: string; emailVerified: boolean; name: string | null };

/** แลก code เป็น access token แล้วอ่านข้อมูลผู้ใช้จาก Google */
export async function fetchGoogleProfile(request: Request, code: string): Promise<GoogleProfile> {
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: googleRedirectUri(request),
      grant_type: "authorization_code",
    }),
  });
  if (!tokenResponse.ok) throw new Error(`Google token exchange failed: ${tokenResponse.status}`);
  const { access_token: accessToken } = (await tokenResponse.json()) as { access_token?: string };
  if (!accessToken) throw new Error("Google token exchange returned no access token");

  const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!profileResponse.ok) throw new Error(`Google userinfo failed: ${profileResponse.status}`);
  const profile = (await profileResponse.json()) as { sub?: string; email?: string; email_verified?: boolean; name?: string };
  if (!profile.sub || !profile.email) throw new Error("Google profile is missing sub/email");
  return { sub: profile.sub, email: profile.email.toLowerCase(), emailVerified: profile.email_verified === true, name: profile.name ?? null };
}

/** หน้าที่จะกลับไปหลังเข้าสู่ระบบ: รับเฉพาะ path ภายในเว็บนี้ */
export function safeNextPath(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : null;
}
