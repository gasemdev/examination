import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import "./globals.css";

export const metadata: Metadata = {
  // ค่าเริ่มต้นกลาง ๆ หน้าใต้ /[lang] ตั้งชื่อและคำอธิบายตามภาษาเอง
  title: "Examio",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // lang ของหน้าเว็บตามภาษาที่ใช้อยู่ (th/en)
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <head>
        {/* ตั้งธีมจาก localStorage ก่อนหน้าแสดงผล ทุกหน้าจึงได้ธีมเดียวกัน (กันกะพริบดำ→ขาว) */}
        <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("examio-theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}` }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
