// @vitest-environment jsdom
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { bookingsInCalendar } from './calendar';
import { flightNumber, guessKind } from './guess';
import { bookingsInHtml } from './markup';
import { mailParts, partText } from './mime';
import { bookingInPass } from './pass';
import { readBookings, withoutTwins } from './read';
import { booking, momentOf } from './types';

const bytes = (text: string) => new TextEncoder().encode(text);
const jsonLd = (value: unknown) =>
  `<html><script type="application/ld+json">${JSON.stringify(value)}</script><p>Hello</p></html>`;

const flight = (part: object = {}) => ({
  '@context': 'http://schema.org',
  '@type': 'FlightReservation',
  reservationNumber: 'RXJ34P',
  reservationStatus: 'http://schema.org/ReservationConfirmed',
  underName: { '@type': 'Person', name: 'Eva Green' },
  reservationFor: {
    '@type': 'Flight',
    flightNumber: '1793',
    airline: { '@type': 'Airline', name: 'Turkish Airlines', iataCode: 'TK' },
    departureAirport: { '@type': 'Airport', name: 'Stockholm Arlanda', iataCode: 'ARN' },
    departureTime: '2027-06-18T11:20:00+02:00',
    arrivalAirport: { '@type': 'Airport', name: 'Istanbul', iataCode: 'IST' },
    arrivalTime: '2027-06-18T15:55:00+03:00',
  },
  ...part,
});

/** A ZIP with one packed file in it, as a pass is. */
function zipOf(name: string, content: string, comment = '') {
  const data = deflateRawSync(bytes(content));
  const file = bytes(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt16LE(file.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(8, 10);
  entry.writeUInt32LE(data.length, 20);
  entry.writeUInt32LE(content.length, 24);
  entry.writeUInt16LE(file.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + file.length + data.length, 16);
  end.writeUInt16LE(comment.length, 20);
  return new Uint8Array(Buffer.concat([local, file, data, entry, file, end, Buffer.from(comment)]));
}

describe('times as they are written', () => {
  it('knows the moment only with a zone', () => {
    expect(momentOf('2027-06-18T11:20:00+0200')).toEqual({
      date: '2027-06-18',
      time: '11:20',
      instant: '2027-06-18T09:20:00.000Z',
    });
    expect(momentOf('2027-06-18T11:20')).toEqual({
      date: '2027-06-18',
      time: '11:20',
      instant: null,
    });
    expect(momentOf('2027-06-18')).toEqual({ date: '2027-06-18', time: null, instant: null });
    for (const bad of ['tomorrow', '2027-13-41', '2027-06-18T31:20', 5, null, undefined])
      expect(momentOf(bad)).toBeNull();
  });
});

describe('reservations written for machines', () => {
  it('reads a flight, and leaves the traveller out', () => {
    const [found] = bookingsInHtml(jsonLd([flight()]));
    expect(found).toMatchObject({
      kind: 'flight',
      vehicle: 'TK 1793',
      operator: 'Turkish Airlines',
      reference: 'RXJ34P',
      cancelled: false,
      from: { name: 'Stockholm Arlanda (ARN)' },
      to: { name: 'Istanbul (IST)' },
      start: { instant: '2027-06-18T09:20:00.000Z' },
      end: { instant: '2027-06-18T12:55:00.000Z' },
    });
    expect(JSON.stringify(found)).not.toContain('Eva');
  });

  it('makes two steps of a hotel stay, and finds bookings in a package', () => {
    const found = bookingsInHtml(
      jsonLd({
        '@type': 'ReservationPackage',
        subReservation: [
          {
            '@type': 'LodgingReservation',
            reservationNumber: 'abc456',
            checkinTime: '2027-06-18T16:00:00+03:00',
            checkoutTime: '2027-06-20',
            reservationFor: {
              '@type': 'Hotel',
              name: 'Hotel Sultan',
              telephone: '+90 212 555 01 01',
              address: {
                '@type': 'PostalAddress',
                streetAddress: 'Divan Yolu 1',
                addressLocality: 'Istanbul',
                postalCode: '34122',
                addressCountry: { '@type': 'Country', name: 'Türkiye' },
              },
              geo: { latitude: '41.007', longitude: 28.977 },
            },
          },
          {
            '@type': 'FoodEstablishmentReservation',
            startTime: '2027-06-18T19:30',
            reservationFor: { '@type': 'Restaurant', name: 'Balıkçı', address: 'Sahil 4' },
          },
        ],
      }),
    );
    expect(found.map((b) => [b.kind, b.start.date, b.start.time])).toEqual([
      ['checkIn', '2027-06-18', '16:00'],
      ['checkOut', '2027-06-20', null],
      ['meal', '2027-06-18', '19:30'],
    ]);
    expect(found[0]).toMatchObject({
      place: {
        name: 'Hotel Sultan',
        address: 'Divan Yolu 1, 34122 Istanbul, Türkiye',
        geo: { lat: 41.007, lng: 28.977 },
      },
      phone: '+90 212 555 01 01',
    });
    expect(found[2]).toMatchObject({ title: 'Balıkçı', place: { address: 'Sahil 4' } });
  });

  it('reads microdata on the words themselves', () => {
    const [found] = bookingsInHtml(`
      <div itemscope itemtype="http://schema.org/TrainReservation">
        <meta itemprop="reservationNumber" content="SJ7X2"/>
        <link itemprop="reservationStatus" href="http://schema.org/ReservationCancelled"/>
        <div itemprop="reservationFor" itemscope itemtype="http://schema.org/TrainTrip">
          <span itemprop="trainNumber">SJ 531</span>
          <div itemprop="departureStation" itemscope itemtype="http://schema.org/TrainStation">
            <b itemprop="name">Stockholm C</b></div>
          <time itemprop="departureTime" datetime="2027-06-18T08:21:00+02:00">08.21</time>
          <div itemprop="arrivalStation" itemscope itemtype="http://schema.org/TrainStation">
            <b itemprop="name">Göteborg C</b></div>
        </div>
      </div>`);
    expect(found).toMatchObject({
      kind: 'train',
      vehicle: 'SJ 531',
      reference: 'SJ7X2',
      cancelled: true,
      from: { name: 'Stockholm C' },
      to: { name: 'Göteborg C' },
      start: { time: '08:21' },
    });
  });

  it('reads the event of a saved web page, and survives broken data', () => {
    const page = `<script type="application/ld+json">{ "@type": "Event", oops }</script>
      <script type="application/ld+json"><!--
      {"@graph":[{"@type":"WebSite","name":"x"},{"@type":["MusicEvent"],"name":"Midsummer\\n concert",
      "startDate":"2027-06-19T19:00","endDate":"2027-06-19T21:00","location":{"@type":"Place","name":"Skansen"}}]}
      --></script>`;
    expect(bookingsInHtml(page)).toMatchObject([
      {
        kind: 'event',
        title: 'Midsummer concert',
        place: { name: 'Skansen' },
        end: { time: '21:00' },
      },
    ]);
    expect(bookingsInHtml('<p>Nothing</p>')).toEqual([]);
    expect(bookingsInHtml(jsonLd({ '@type': 'FlightReservation' }))).toEqual([]);
    expect(bookingsInHtml(jsonLd([null, 4, 'x', { '@type': 7 }]))).toEqual([]);
  });

  it('does not run what is in the page', () => {
    bookingsInHtml('<script>globalThis.wasRun = true</script><img src=x onerror="wasRun = true">');
    expect((globalThis as { wasRun?: boolean }).wasRun).toBeUndefined();
  });
});

describe('calendar files', () => {
  const calendar = (event: string) =>
    ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', event, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');

  it('reads times in Outlook’s zones, folded lines and signs', () => {
    const [found] = bookingsInCalendar(
      calendar(
        [
          'DTSTART;TZID="W. Europe Standard Time":20270618T083000',
          'DURATION:PT1H15M',
          'SUMMARY:Flight SK1415\\, Stockh',
          ' olm – Copenhagen',
          'LOCATION:Arlanda\\, Terminal 5',
          'BEGIN:VALARM',
          'DTSTART:19990101T000000Z',
          'DESCRIPTION:Reminder',
          'END:VALARM',
        ].join('\r\n'),
      ),
    );
    expect(found).toMatchObject({
      kind: 'flight',
      vehicle: 'SK 1415',
      title: 'Flight SK1415, Stockholm – Copenhagen',
      place: { name: 'Arlanda', address: 'Terminal 5' },
      start: { time: '08:30', instant: '2027-06-18T06:30:00.000Z' },
      end: { time: '09:45', instant: '2027-06-18T07:45:00.000Z' },
    });
  });

  it('leaves the zone open when nobody wrote it, and knows whole days and calls off', () => {
    expect(
      bookingsInCalendar(calendar('DTSTART:20270618T083000\r\nSUMMARY:Meeting'))[0],
    ).toMatchObject({ kind: 'other', start: { time: '08:30', instant: null } });
    expect(
      bookingsInCalendar(
        calendar(
          'DTSTART;VALUE=DATE:20270618\nDTEND;VALUE=DATE:20270619\nSUMMARY:Hotell\nSTATUS:CANCELLED',
        ),
      )[0],
    ).toMatchObject({ kind: 'checkIn', start: { time: null }, end: null, cancelled: true });
    expect(bookingsInCalendar(calendar('SUMMARY:No time'))).toEqual([]);
    expect(bookingsInCalendar('BEGIN:VEVENT\nnonsense')).toEqual([]);
  });

  it('guesses from the title in the app’s languages', () => {
    expect(guessKind('Middag på Krogen')).toBe('meal');
    expect(guessKind('Flygresa till Rom')).toBe('flight');
    expect(guessKind('Поезд в Казань')).toBe('train');
    expect(guessKind('عشاء في المدينة القديمة')).toBe('meal');
    expect(guessKind('Volleyball')).toBe('other');
    expect(flightNumber('Your flight TK1793 to Istanbul')).toBe('TK 1793');
    expect(flightNumber('Summer 2027')).toBeNull();
  });
});

describe('Wallet passes', () => {
  const boarding = {
    organizationName: 'Turkish Airlines',
    relevantDate: '2027-06-18T10:40:00+02:00',
    barcodes: [{ message: 'SECRET' }],
    boardingPass: {
      transitType: 'PKTransitTypeAir',
      primaryFields: [
        { key: 'depart', label: 'STOCKHOLM ARLANDA', value: 'ARN' },
        { key: 'arrive', label: 'arrive_label', value: 'IST' },
      ],
      auxiliaryFields: [
        { key: 'passenger', value: 'GREEN/EVA' },
        { key: 'flightNo', value: 'TK1793' },
        { key: 'pnr', value: 'RXJ34P' },
      ],
    },
  };

  it('reads a boarding pass out of its archive', async () => {
    const file = new File([zipOf('pass.json', JSON.stringify(boarding), 'a comment')], 'x.pkpass');
    const { bookings } = await readBookings(file);
    expect(bookings).toMatchObject([
      {
        kind: 'flight',
        vehicle: 'TK 1793',
        reference: 'RXJ34P',
        from: { name: 'STOCKHOLM ARLANDA (ARN)' },
        to: { name: 'IST' },
        start: { instant: '2027-06-18T08:40:00.000Z' },
      },
    ]);
    expect(JSON.stringify(bookings)).not.toMatch(/GREEN|SECRET/);
  });

  it('reads an event ticket, and nothing from a shop’s card or a broken file', async () => {
    expect(
      bookingInPass({
        description: 'Ticket',
        relevantDate: '2027-06-19T19:00+02:00',
        locations: [{ latitude: 59.32, longitude: 18.1 }],
        eventTicket: {
          primaryFields: [{ key: 'event', value: 'Midsummer concert' }],
          secondaryFields: [{ key: 'venue', value: 'Skansen' }],
        },
      }),
    ).toMatchObject({
      kind: 'event',
      title: 'Midsummer concert',
      place: { name: 'Skansen', geo: { lat: 59.32, lng: 18.1 } },
    });
    expect(bookingInPass({ storeCard: {}, relevantDate: '2027-06-19T19:00Z' })).toBeNull();
    for (const bad of [bytes('PK nonsense'), new Uint8Array(), zipOf('other.json', '{}')])
      expect((await readBookings(new File([bad], 'x.pkpass'))).bookings).toEqual([]);
  });
});

describe('emails', () => {
  const html = jsonLd([flight(), flight({ underName: { name: 'Adam Green' } })]);
  const quoted = [...bytes(html)]
    .map((b) =>
      b === 61 || b > 126
        ? `=${b.toString(16).toUpperCase().padStart(2, '0')}`
        : String.fromCharCode(b),
    )
    .join('')
    .replace(/(.{70})/g, '$1=\r\n');
  const mail = [
    'Subject: =?UTF-8?Q?Din_resa?=',
    'Content-Type: multipart/mixed;',
    '\tboundary="outer"',
    '',
    'Not shown.',
    '--outer',
    'Content-Type: multipart/alternative; boundary=inner',
    '',
    '--inner',
    'Content-Type: text/plain; charset=iso-8859-1',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    'Tr=E5dg=E5rden',
    '--inner',
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    quoted,
    '--inner--',
    '--outer',
    'Content-Type: text/calendar',
    '',
    'BEGIN:VEVENT',
    'DTSTART:20270618T092000Z',
    'SUMMARY:TK 1793 ARN-IST',
    'END:VEVENT',
    '--outer',
    'Content-Type: application/pdf',
    "Content-Disposition: attachment; filename*=UTF-8''Biljett%20%C3%A5r.pdf",
    'Content-Transfer-Encoding: base64',
    '',
    'JVBERi0x',
    'LjQ=',
    '--outer--',
  ].join('\r\n');

  it('finds the parts, their names and their letters', () => {
    const parts = mailParts(bytes(mail));
    expect(parts.map((p) => [p.type, p.name])).toEqual([
      ['text/plain', null],
      ['text/html', null],
      ['text/calendar', null],
      ['application/pdf', 'Biljett år.pdf'],
    ]);
    expect(partText(parts[0]!)).toBe('Trådgården');
    expect(partText(parts[3]!)).toBe('%PDF-1.4');
  });

  it('makes one booking of two travellers and a calendar file, and keeps the PDF aside', async () => {
    const { bookings, papers, unknown } = await readBookings(new File([mail], 'resa.eml'));
    expect(bookings).toHaveLength(1);
    expect(bookings[0]).toMatchObject({ kind: 'flight', vehicle: 'TK 1793' });
    expect(papers.map((p) => [p.name, p.type])).toEqual([['Biljett år.pdf', 'application/pdf']]);
    expect(unknown).toBe(false);
  });

  it('reads an email in an email, and nothing endless', async () => {
    const forwarded = `Content-Type: multipart/mixed; boundary=x\n\n--x\nContent-Type: message/rfc822\n\n${mail}\n--x--`;
    expect((await readBookings(new File([forwarded], 'fw.eml'))).bookings).toHaveLength(1);
    const deep = 'Content-Type: message/rfc822\n\n'.repeat(500) + mail;
    expect((await readBookings(new File([deep], 'deep.eml'))).bookings).toEqual([]);
  });

  it('keeps a PDF, and says when it does not know a file', async () => {
    const pdf = await readBookings(
      new File(['%PDF-1.4'], 'ticket.pdf', { type: 'application/pdf' }),
    );
    expect(pdf).toMatchObject({ bookings: [], unknown: false });
    expect(pdf.papers).toHaveLength(1);
    expect((await readBookings(new File(['x'], 'mail.msg'))).unknown).toBe(true);
  });
});

describe('twins', () => {
  const start = momentOf('2027-06-18T19:00+02:00')!;
  it('keeps two dinners at the same time apart', () => {
    expect(
      withoutTwins([
        booking('meal', start, { title: 'A' }),
        booking('meal', start, { title: 'B' }),
        booking('meal', start, { title: 'A', phone: '112' }),
      ]).map((b) => [b.title, b.phone]),
    ).toEqual([
      ['A', '112'],
      ['B', null],
    ]);
  });
});
