import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";

import { routing } from "@/i18n/routing";

const handleI18n = createMiddleware(routing);

export default function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (pathname === "/" && !request.cookies.has("examio_session")) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = `/${routing.defaultLocale}/login`;
    return NextResponse.redirect(loginUrl);
  }

  const localeMatch = pathname.match(/^\/(th|en)(\/.*)?$/);
  const locale = localeMatch?.[1];
  const isProtectedRoute = locale && (pathname === `/${locale}` || pathname.startsWith(`/${locale}/exam`) || pathname.startsWith(`/${locale}/history`) || pathname.startsWith(`/${locale}/admin`));

  if (isProtectedRoute && !request.cookies.has("examio_session")) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = `/${locale}/login`;
    // หน้าแรก (/th, /en) ไปหน้า landing ไม่ใส่ next (มี next จะเปิดฟอร์มเข้าสู่ระบบทันที) เข้าสู่ระบบแล้วก็กลับหน้าแรกอยู่แล้ว
    loginUrl.search = pathname === `/${locale}` ? "" : `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(loginUrl);
  }

  return handleI18n(request);
}

export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
