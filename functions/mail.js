/**
 * 用 Gmail 寄信（SMTP + 應用程式密碼）。
 *
 * 應用程式密碼要在寄件的 Google 帳戶開啟兩步驟驗證後，到 https://myaccount.google.com/apppasswords 建立，
 * 再存進 Secret Manager（GMAIL_USER、GMAIL_APP_PASSWORD），不會出現在程式碼或 git 裡。
 */
import nodemailer from 'nodemailer';

let transport = null;
let transportUser = null;

/**
 * @param {{ user: string, pass: string }} account
 * @param {{ to: string, subject: string, text: string, html?: string }} mail
 */
export async function sendMail(account, { to, subject, text, html }) {
  const user = account.user.trim();
  // 應用程式密碼顯示時是 4 組 4 個字，貼上時常常連空白一起貼
  const pass = account.pass.replace(/\s+/g, '');
  if (!transport || transportUser !== user) {
    transport = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
    transportUser = user;
  }
  await transport.sendMail({ from: { name: '崇德心靈種子', address: user }, to, subject, text, html });
}
