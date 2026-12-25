import { describe, expect, it } from 'vitest';
import {
  CHAT_MESSAGE_MAX,
  chatThreadKey,
  normalizeChatText,
  sendChatMessageInputSchema,
} from './chat';

const base = { tripId: 'abc123', to: { kind: 'trip' }, clientId: 'c1' };

describe('chat text', () => {
  it('unifies line endings, drops control characters and trims', () => {
    expect(normalizeChatText('  Hi\r\nall\u0007!\t \n')).toBe('Hi\nall!');
  });

  it('keeps at most two empty lines in a row', () => {
    expect(normalizeChatText('a\n\n\n\n\n\nb')).toBe('a\n\n\nb');
  });

  it('refuses empty and over-long messages', () => {
    expect(sendChatMessageInputSchema.safeParse({ ...base, text: ' \n\t ' }).success).toBe(false);
    expect(
      sendChatMessageInputSchema.safeParse({ ...base, text: 'x'.repeat(CHAT_MESSAGE_MAX + 1) })
        .success,
    ).toBe(false);
    expect(sendChatMessageInputSchema.parse({ ...base, text: ' Hello ' }).text).toBe('Hello');
  });
});

describe('chat targets', () => {
  it('takes the group chat or a line to the organizers, and nothing else', () => {
    const ok = (to: unknown) => sendChatMessageInputSchema.safeParse({ ...base, to, text: 'Hi' });
    expect(ok({ kind: 'trip' }).success).toBe(true);
    expect(ok({ kind: 'organizers' }).success).toBe(true);
    expect(ok({ kind: 'organizers', memberId: 'm1' }).success).toBe(true);
    expect(ok({ kind: 'trip', memberId: 'm1' }).success).toBe(false);
    expect(ok({ kind: 'partner' }).success).toBe(false);
  });

  it('keys threads per trip and per member', () => {
    expect(chatThreadKey('trip')).toBe('trip');
    expect(chatThreadKey('organizers', 'm1')).toBe('organizers:m1');
    expect(() => chatThreadKey('organizers')).toThrow();
    expect(() => chatThreadKey('organizers', 'a:b')).toThrow();
  });
});
