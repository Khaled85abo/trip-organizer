import nodemailer from 'nodemailer';
import type { Logger } from '../logger';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/** Text with every email address replaced. */
export function redactAddresses(text: string): string {
  return text.replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g, '<address>');
}

/** SMTP through nodemailer. Mailpit catches every message in development. */
export function smtpMailer(smtpUrl: string, from: string, logger: Logger): Mailer {
  const transport = nodemailer.createTransport(smtpUrl);
  return {
    async send(message) {
      try {
        await transport.sendMail({ from, ...message });
      } catch (err) {
        // Never log the message, its subject (sign-in codes, trip titles) or an
        // address: SMTP errors usually quote the recipient
        // (docs/plans/security-review-2.md, S51).
        const e = err as Error & { code?: string; responseCode?: number; command?: string };
        logger.error(
          {
            code: e.code,
            responseCode: e.responseCode,
            command: e.command,
            err: redactAddresses(e.message ?? ''),
          },
          'Email failed',
        );
        throw new Error('Email could not be sent');
      }
    },
  };
}

/** Collects messages in memory (tests). */
export function memoryMailer(): Mailer & { outbox: MailMessage[] } {
  const outbox: MailMessage[] = [];
  return {
    outbox,
    async send(message) {
      outbox.push(message);
    },
  };
}
