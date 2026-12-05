import { NextResponse } from "next/server";

import { GOOGLE_STATE_COOKIE, appOrigin, googleAuthUrl, googleConfigured, newGoogleState, safeNextPath } from "@/lib/google-oauth";

/** GET /api/auth/google?locale=th&next=/th/exam → ไปหน้าเลือกบัญชีของ Google (&upgrade=1 = บัญชีทดลองขอสมัครเป็นนักเรียนจริง) */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const locale = url.searchParams.get("locale") === "en" ? "en" : "th";
  if (!googleConfigured()) {
    return NextResponse.redirect(`${appOrigin(request)}/${locale}/login?mode=form&error=google_unavailable`);
  }

  const state = newGoogleState(locale, safeNextPath(url.searchParams.get("next")), url.searchParams.get("upgrade") === "1");
  const response = NextResponse.redirect(googleAuthUrl(request, state.state));
  response.cookies.set(GOOGLE_STATE_COOKIE, JSON.stringify(state), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 60 * 10,
  });
  return response;
}
