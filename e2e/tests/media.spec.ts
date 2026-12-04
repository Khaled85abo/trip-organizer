import { expect, test, type Page } from '@playwright/test';
import { crc32, deflateSync } from 'node:zlib';
import { expectAccessible, signIn } from './helpers';

/**
 * Phase 3.2 end to end: a member adds a photo, files a ticket with a code and
 * sees it as a QR code, and fills in their who's-who card. Uses member12 (who
 * also owns the trips live.spec creates) on a trip of their own.
 */

/** A small gradient PNG, made here so no binary fixture lives in the repo. */
function png(width: number, height: number): Buffer {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = y * (width * 3 + 1) + 1 + x * 3;
      rows[at] = 80 + x * 2;
      rows[at + 1] = 140 + y * 2;
      rows[at + 2] = 230 - x;
    }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function createTrip(page: Page, title: string): Promise<string> {
  const session = (await (await page.request.get('/api/auth/session')).json()) as {
    parseSessionToken: string;
  };
  const created = await page.request.post('http://localhost:1337/parse/functions/createTrip', {
    headers: {
      'X-Parse-Application-Id': 'trip-organizer',
      'X-Parse-Session-Token': session.parseSessionToken,
    },
    data: {
      title: { default: title },
      startDate: '2027-06-18',
      endDate: '2027-06-20',
      timeZone: 'Europe/Stockholm',
      theme: { id: 'archipelago', mode: 'auto' },
    },
  });
  expect(created.ok()).toBe(true);
  return ((await created.json()) as { result: { tripId: string } }).result.tripId;
}

test('photos, documents with a QR code, and a who’s-who card', async ({ page }) => {
  await signIn(page, { email: 'member12@example.test', password: 'member' });
  const tripId = await createTrip(page, `Skärgård ${Date.now()}`);

  // Photos: the upload is re-encoded, claimed and shown through a signed URL.
  await page.goto(`/en/trips/${tripId}/photos`);
  await expect(page.getByRole('heading', { name: 'No photos yet' })).toBeVisible();
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'sunset.png', mimeType: 'image/png', buffer: png(64, 48) });
  const photo = page.getByRole('button', { name: /^Photo by / });
  await expect(photo).toBeVisible({ timeout: 15_000 });
  await expect(photo.locator('img')).toHaveAttribute('src', /^https?:\/\//);
  await expectAccessible(page);

  // Documents: a ticket with a booking code shows as a QR code.
  await page.goto(`/en/trips/${tripId}/documents`);
  await page.getByRole('button', { name: 'Add a document' }).first().click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Name').fill('Ferry ticket');
  await form.getByLabel(/Code to show/).fill('WAX-742-0042');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await page.getByRole('button', { name: 'Show the code for Ferry ticket' }).click();
  await expect(page.getByRole('img', { name: 'QR code for Ferry ticket' })).toBeVisible();
  await expect(page.getByRole('dialog').getByText('WAX-742-0042')).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('Escape');

  // Who's who: the member's own card.
  await page.goto(`/en/trips/${tripId}/directory`);
  await page.getByRole('button', { name: 'Edit your card' }).click();
  const card = page.getByRole('dialog');
  await card.getByLabel(/About you/).fill('Here for the sauna and the kayaks.');
  await card.getByLabel(/Hometown/).fill('Göteborg');
  await card.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(card).toBeHidden();
  await expect(page.getByText('Here for the sauna and the kayaks.')).toBeVisible();
  await expectAccessible(page);
});
