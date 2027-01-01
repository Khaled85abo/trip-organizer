import { z } from 'zod';

/**
 * A step's Wi-Fi (docs/plans/close-at-hand.md, section 4): the network, its
 * password, and what to do on the page that opens, if one does. Without a
 * password the network is open. Only the group sees it.
 */
const utf8Length = (text: string) =>
  [...text].reduce((n, c) => {
    const code = c.codePointAt(0)!;
    return n + (code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4);
  }, 0);

export const wifiSchema = z.strictObject({
  /** Exactly as the phone lists it: at most 32 bytes, as a network's name is. */
  name: z
    .string()
    .trim()
    .min(1)
    .refine((name) => utf8Length(name) <= 32, {
      message: 'A network’s name is at most 32 letters',
    }),
  /** WPA, WPA2 or WPA3: 8 to 63 characters, spaces at its ends included. */
  password: z.string().min(8).max(63).optional(),
  /** "Log in with your room number and surname." */
  note: z.string().trim().min(1).max(200).optional(),
});
export type Wifi = z.infer<typeof wifiSchema>;

/** The characters that mean something in the code itself. */
const escaped = (text: string) => text.replace(/[\\;,":]/g, '\\$&');

/** What a phone's camera reads to join the network (the ZXing form, which iOS and Android know). */
export function wifiPayload({ name, password }: Pick<Wifi, 'name' | 'password'>): string {
  return password
    ? `WIFI:T:WPA;S:${escaped(name)};P:${escaped(password)};;`
    : `WIFI:T:nopass;S:${escaped(name)};;`;
}
