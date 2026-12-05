import nodemailer, { type Transporter } from "nodemailer";

/**
 * ส่งอีเมลผ่าน SMTP (ตั้งค่าใน .env: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM)
 * ยังไม่ตั้งค่า: ตอนพัฒนา (ไม่ใช่ production) พิมพ์เนื้อหาอีเมลลง console ของเซิร์ฟเวอร์แทน
 */
export function mailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM);
}

let transporter: Transporter | null = null;

export async function sendMail(message: { to: string; subject: string; text: string; html: string }) {
  if (!mailConfigured()) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP is not configured (SMTP_HOST, MAIL_FROM)");
    console.info(`[mail:dev] to=${message.to} subject=${message.subject}\n${message.text}`);
    return;
  }
  const port = Number(process.env.SMTP_PORT || 587);
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  await transporter.sendMail({ from: process.env.MAIL_FROM, ...message });
}

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
