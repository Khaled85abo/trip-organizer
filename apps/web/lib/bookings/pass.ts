import { flightNumber } from './guess';
import {
  booking,
  momentOf,
  oneLine,
  type Booking,
  type BookingKind,
  type BookingPlace,
} from './types';

/**
 * A Wallet pass (`.pkpass`): a boarding pass or an event ticket. Its fields
 * are free text; where the pass also describes itself (`semantics`), that is
 * better. The traveller's name and the code to scan are not taken along.
 */
type Json = Record<string, unknown>;
const object = (value: unknown): Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : {};
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.map(object) : []);

const kinds: Record<string, BookingKind> = {
  PKTransitTypeAir: 'flight',
  PKTransitTypeTrain: 'train',
  PKTransitTypeBus: 'bus',
  PKTransitTypeBoat: 'ferry',
};

export function bookingInPass(json: unknown): Booking | null {
  const pass = object(json);
  const leg = pass.boardingPass ? object(pass.boardingPass) : null;
  const event = pass.eventTicket ? object(pass.eventTicket) : null;
  const card = leg ?? event;
  if (!card) return null;
  const facts = object(pass.semantics);
  const groups = [
    'headerFields',
    'primaryFields',
    'secondaryFields',
    'auxiliaryFields',
    'backFields',
  ];
  const fields = groups.flatMap((group) => list(card[group]));
  const field = (pattern: RegExp, max?: number) => {
    const found = fields.find((f) => pattern.test(String(f.key ?? '')));
    return found ? oneLine(found.value, max) : null;
  };
  const moment = (...values: unknown[]) => {
    for (const value of values) {
      const found = momentOf(value);
      if (found) return found;
    }
    return null;
  };
  const dates = list(pass.relevantDates);
  const relevant = [pass.relevantDate, dates[0]?.date, dates[0]?.startDate];
  const dated = fields.map((f) => f.value).filter((v) => momentOf(v)?.time);
  const operator = oneLine(facts.transitProvider, 80) ?? oneLine(pass.organizationName, 80);
  const reference = field(/pnr|booking|confirm|reference|locator|bokning/i, 60);

  if (leg) {
    const kind = kinds[String(leg.transitType)] ?? 'other';
    const start = moment(
      facts.currentDepartureDate,
      facts.originalDepartureDate,
      dated[0],
      ...relevant,
    );
    if (!start) return null;
    const [from, to] = list(leg.primaryFields);
    const number = oneLine(facts.flightNumber, 12);
    const code = oneLine(facts.airlineCode, 3);
    return booking(kind, start, {
      end: moment(facts.currentArrivalDate, facts.originalArrivalDate, dated[1]),
      from: stop(from, facts.departureAirportName ?? facts.departureStationName),
      to: stop(to, facts.destinationAirportName ?? facts.destinationStationName),
      vehicle:
        (number ? (code ? `${code} ${number}` : number) : null) ??
        flightNumber(field(/flight|flyg|vol/i) ?? '') ??
        field(/train|vehicle|bus/i, 40),
      operator,
      reference,
    });
  }

  const start = moment(facts.eventStartDate, dated[0], ...relevant);
  if (!start) return null;
  const venue = oneLine(facts.venueName) ?? field(/venue|location|place|arena/i);
  const spot = object(facts.venueLocation ?? list(pass.locations)[0]);
  const lat = Number(spot.latitude ?? NaN);
  const lng = Number(spot.longitude ?? NaN);
  const near = Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return booking('event', start, {
    title:
      oneLine(facts.eventName) ??
      oneLine(list(card.primaryFields)[0]?.value) ??
      oneLine(pass.description),
    end: moment(facts.eventEndDate),
    place: venue ? { name: venue, ...(near ? { geo: { lat, lng } } : {}) } : null,
    reference,
  });
}

/** A field like `{ label: 'STOCKHOLM ARLANDA', value: 'ARN' }`. */
function stop(field: Json | undefined, full: unknown): BookingPlace | null {
  const value = oneLine(field?.value);
  const label = oneLine(field?.label);
  // A label in the pass's own word list (`origin_label`) or a plain "From" is no name.
  const told =
    oneLine(full) ??
    (label && value && value.length <= 4 && !/[_.]/.test(label) && label.length > 5 ? label : null);
  const name =
    told && value && value.length <= 4 && !told.includes(value)
      ? `${told} (${value})`
      : (told ?? value);
  return name ? { name: oneLine(name)! } : null;
}
