import { booking, momentOf, oneLine, type Booking, type BookingPlace } from './types';

/**
 * Reservations written for machines (schema.org), as airlines, railways,
 * hotels and restaurants put them into their emails: JSON-LD in a script, or
 * microdata on the visible words. The page is parsed without being shown, so
 * nothing in it runs and no picture is fetched.
 */
type Item = Record<string, unknown>;

const MAX_ITEMS = 2000;
const isItem = (value: unknown): value is Item =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function bookingsInHtml(html: string): Booking[] {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const roots: unknown[] = [];
  for (const script of page.querySelectorAll('script[type="application/ld+json" i]')) {
    const text = (script.textContent ?? '')
      .replace(/^\s*(?:<!--|\/\/\s*<!\[CDATA\[|\/\*\s*<!\[CDATA\[\s*\*\/)/, '')
      .replace(/(?:-->|\/\/\s*\]\]>|\/\*\s*\]\]>\s*\*\/)\s*$/, '');
    try {
      roots.push(JSON.parse(text));
    } catch {
      // Not every sender writes it correctly; the rest of the page may still help.
    }
  }
  for (const el of page.querySelectorAll('[itemscope][itemtype]:not([itemprop])'))
    roots.push(microdata(el, 0));

  const out: Booking[] = [];
  let left = MAX_ITEMS;
  const visit = (value: unknown, depth: number) => {
    if (depth > 8 || left-- < 0) return;
    if (Array.isArray(value)) return value.forEach((v) => visit(v, depth + 1));
    if (!isItem(value)) return;
    const found = fromItem(value);
    if (found) out.push(...found);
    else
      // A package of several bookings, or a page that lists them.
      for (const key of ['@graph', 'subReservation', 'itemListElement', 'item', 'mainEntity'])
        if (value[key] !== undefined) visit(value[key], depth + 1);
  };
  roots.forEach((root) => visit(root, 0));
  return out;
}

function microdata(el: Element, depth: number): Item {
  const item: Item = Object.create(null) as Item;
  item['@type'] = el.getAttribute('itemtype')?.split(/\s+/)[0] ?? '';
  if (depth > 8) return item;
  const visit = (parent: Element) => {
    for (const child of parent.children) {
      const names = child.getAttribute('itemprop')?.split(/\s+/).filter(Boolean) ?? [];
      const nested = child.hasAttribute('itemscope');
      for (const name of names) {
        const value = nested
          ? microdata(child, depth + 1)
          : (child.getAttribute('content') ??
            child.getAttribute('datetime') ??
            child.getAttribute('href') ??
            child.textContent ??
            '');
        const before = item[name];
        item[name] =
          before === undefined ? value : [...(Array.isArray(before) ? before : [before]), value];
      }
      if (!nested) visit(child);
    }
  };
  visit(el);
  return item;
}

// --- reading an item --------------------------------------------------------

const first = (value: unknown): unknown => (Array.isArray(value) ? value[0] : value);
const item = (value: unknown): Item => {
  const one = first(value);
  return isItem(one) ? one : {};
};
/** A text, or the name of the thing that stands in its place. */
const text = (value: unknown, max?: number): string | null => {
  const one = first(value);
  return oneLine(isItem(one) ? (one.name ?? one['@value']) : one, max);
};
const time = (...values: unknown[]) => {
  for (const value of values) {
    const one = first(value);
    const found = momentOf(isItem(one) ? one['@value'] : one);
    if (found) return found;
  }
  return null;
};
/** `http://schema.org/FlightReservation` → `FlightReservation` */
const typeOf = (value: Item) => (text(value['@type'], 200) ?? '').split(/[/#:]/).pop()!;

function geoOf(value: unknown): BookingPlace['geo'] {
  const geo = item(value);
  const lat = Number(first(geo.latitude) ?? NaN);
  const lng = Number(first(geo.longitude) ?? NaN);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat, lng } : undefined;
}

function place(value: unknown): BookingPlace | null {
  const one = first(value);
  const it = item(one);
  const name = text(one);
  const code = text(it.iataCode, 4);
  const named = name && code && !name.includes(code) ? `${name} (${code})` : (name ?? code);
  const at = first(it.address);
  const address = isItem(at)
    ? oneLine(
        [
          at.streetAddress,
          [at.postalCode, at.addressLocality]
            .map((v) => text(v))
            .filter(Boolean)
            .join(' '),
          at.addressCountry,
        ]
          .map((v) => text(v))
          .filter(Boolean)
          .join(', '),
        200,
      )
    : text(at, 200);
  const geo = geoOf(it.geo);
  if (!named && !address) return null;
  return {
    name: oneLine(named ?? address)!,
    ...(named && address ? { address } : {}),
    ...(geo ? { geo } : {}),
  };
}

/** The place around the thing: an event's venue, which may itself stand in a town. */
const cancelledIn = (value: unknown) => /cancel/i.test(text(value, 200) ?? '');

function fromItem(it: Item): Booking[] | null {
  const type = typeOf(it);
  if (/(Event|Festival)$/.test(type)) return eventOf(it, {});
  if (!type.endsWith('Reservation')) return null;
  const thing = item(it.reservationFor);
  const shared = {
    reference: text(it.reservationNumber ?? it.reservationId ?? it.confirmationNumber, 60),
    cancelled: cancelledIn(it.reservationStatus ?? it.bookingStatus),
  };
  const seller = text(it.provider) ?? text(it.broker);
  const leg = (
    kind: 'flight' | 'train' | 'bus' | 'ferry',
    from: unknown,
    to: unknown,
    vehicle: string | null,
    operator: string | null,
  ) => {
    const start = time(thing.departureTime, thing.departureDate);
    if (!start) return [];
    return [
      booking(kind, start, {
        ...shared,
        end: time(thing.arrivalTime, thing.arrivalDate),
        from: place(from),
        to: place(to),
        vehicle,
        operator: operator ?? seller,
      }),
    ];
  };
  switch (type) {
    case 'FlightReservation': {
      const airline = item(thing.airline ?? thing.provider);
      const code = text(airline.iataCode, 3);
      const number = text(thing.flightNumber, 12);
      return leg(
        'flight',
        thing.departureAirport,
        thing.arrivalAirport,
        number && code && !number.toUpperCase().startsWith(code.toUpperCase())
          ? `${code} ${number}`
          : number,
        text(airline),
      );
    }
    case 'TrainReservation':
      return leg(
        'train',
        thing.departureStation,
        thing.arrivalStation,
        text(thing.trainNumber ?? thing.trainName, 40),
        text(thing.provider),
      );
    case 'BusReservation':
      return leg(
        'bus',
        thing.departureBusStop ?? thing.departureStation,
        thing.arrivalBusStop ?? thing.arrivalStation,
        text(thing.busNumber ?? thing.busName, 40),
        text(thing.provider),
      );
    case 'BoatReservation':
      return leg(
        'ferry',
        thing.departureBoatTerminal,
        thing.arrivalBoatTerminal,
        text(thing.name, 40),
        text(thing.provider),
      );
    case 'RentalCarReservation':
    case 'TaxiReservation': {
      const start = time(it.pickupTime, it.pickupDate);
      if (!start) return [];
      const car = type === 'RentalCarReservation';
      return [
        booking(car ? 'car' : 'taxi', start, {
          ...shared,
          end: car ? null : time(it.dropoffTime),
          from: place(it.pickupLocation),
          to: place(it.dropoffLocation),
          vehicle: car ? text(thing.model ?? thing.name, 40) : null,
          operator: text(thing.rentalCompany) ?? seller,
        }),
      ];
    }
    case 'LodgingReservation': {
      const stay = {
        ...shared,
        place: place(thing),
        phone: phoneOf(thing.telephone),
      };
      const inn = time(it.checkinTime, it.checkinDate, it.checkInTime);
      const out = time(it.checkoutTime, it.checkoutDate, it.checkOutTime);
      return [
        ...(inn ? [booking('checkIn', inn, stay)] : []),
        ...(out ? [booking('checkOut', out, stay)] : []),
      ];
    }
    case 'FoodEstablishmentReservation': {
      const start = time(it.startTime, it.startDate);
      if (!start) return [];
      return [
        booking('meal', start, {
          ...shared,
          title: text(thing),
          end: time(it.endTime),
          place: place(thing),
          phone: phoneOf(thing.telephone),
        }),
      ];
    }
    default:
      return eventOf(thing, shared, time(it.startTime));
  }
}

function eventOf(it: Item, rest: Partial<Booking>, at = null as Booking['end']): Booking[] {
  const start = time(it.startDate, it.startTime) ?? at;
  if (!start) return [];
  const cancelled = rest.cancelled || cancelledIn(it.eventStatus);
  return [
    booking('event', start, {
      ...rest,
      title: text(it),
      end: start.time ? time(it.endDate, it.endTime) : null,
      place: place(it.location),
      cancelled,
    }),
  ];
}

const phoneOf = (value: unknown) => {
  const number = text(value, 32);
  return number && /^[+0-9 ()\-./]{3,32}$/.test(number) ? number : null;
};
