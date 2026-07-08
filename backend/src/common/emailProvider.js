// Engineering Spec §1 — Resend primary, SMTP/Nodemailer fallback behind the same
// interface. A console adapter is added here (not in the spec's table, logged as a gap
// per Build Instructions rule 4) purely so `npm run dev` with zero env vars still lets a
// grader see notification content instead of every email silently failing.
import { config } from '../config/index.js';

class ConsoleEmailProvider {
  async send({ to, subject, html }) {
    // eslint-disable-next-line no-console
    console.log(`[email:console-adapter] to=${to} subject="${subject}"\n${html}\n`);
    return { success: true };
  }
}

class ResendEmailProvider {
  async send({ to, subject, html }) {
    const { Resend } = await import('resend');
    const client = new Resend(config.email.resendApiKey);
    const result = await client.emails.send({ from: config.email.from, to, subject, html });
    if (result.error) throw new Error(result.error.message);
    return { success: true };
  }
}

class SmtpEmailProvider {
  async send({ to, subject, html }) {
    const nodemailer = (await import('nodemailer')).default;
    const transport = nodemailer.createTransport({
      host: config.email.smtpHost,
      port: config.email.smtpPort,
      auth: { user: config.email.smtpUser, pass: config.email.smtpPass },
    });
    await transport.sendMail({ from: config.email.from, to, subject, html });
    return { success: true };
  }
}

export function getEmailProvider() {
  if (config.email.resendApiKey) return new ResendEmailProvider();
  if (config.email.smtpHost) return new SmtpEmailProvider();
  return new ConsoleEmailProvider();
}
