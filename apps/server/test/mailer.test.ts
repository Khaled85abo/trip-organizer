import { describe, expect, it } from 'vitest';
import { redactAddresses, smtpMailer } from '../src/email/mailer';
import type { Logger } from '../src/logger';

/** A failed email is logged without the address or the subject (security-review-2.md, S51). */
describe('the mailer', () => {
  it('redacts addresses', () => {
    expect(redactAddresses('550 5.1.1 <anna@example.test>: Recipient address rejected')).toBe(
      '550 5.1.1 <<address>>: Recipient address rejected',
    );
  });

  it('logs a failure without the address or the subject', async () => {
    const lines: unknown[] = [];
    const logger = { error: (...args: unknown[]) => lines.push(args) } as unknown as Logger;
    // Nothing listens on this port: the send fails.
    const mailer = smtpMailer('smtp://127.0.0.1:1', 'from@example.test', logger);
    await expect(
      mailer.send({ to: 'anna@example.test', subject: 'Your code: 123456', html: '', text: '' }),
    ).rejects.toThrow('Email could not be sent');
    const logged = JSON.stringify(lines);
    expect(logged).not.toContain('anna@example.test');
    expect(logged).not.toContain('123456');
  });
});
