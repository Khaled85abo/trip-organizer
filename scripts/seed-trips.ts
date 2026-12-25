/**
 * Two two-week trips to try the app on, chat above all, with the Aleppo and
 * Damascus weather scenes (docs/plans/weather-scenes.md#55-until-organizers-paint-them):
 *
 * - "Old Damascus days": under way, its sixth day today (Syria's time). The
 *   old city's mosques, souqs, palaces and khans, with day trips to Maaloula
 *   and Saidnaya, Bosra, and the Zabadani valley. Olivia Organizer owns it;
 *   Erik Holm is co-organizer.
 * - "Old Aleppo days": starting in two and a half weeks. The citadel, the
 *   Great Mosque, the souqs and Al-Jdeideh, with day trips to Saint Simeon,
 *   Hama and the Dead Cities. Olivia's too.
 *
 * Each has members who accepted their invitations, a plan with its places on
 * the map, the city's scene set, and conversations: in the group chat a
 * pinned message, replies, reactions, an edited message (its earlier version
 * kept) and a deleted one; private lines to the organizers that members
 * started, one an organizer started, and some left unanswered, so both
 * sides have something unread.
 *
 *   npm run infra:up && npm run dev   # in one terminal
 *   npm run seed:trips                # in another
 *
 * Every run replaces the trips of the one before with two new ones, dated from
 * today. Test users sign in through Keycloak as in `npm run seed` (passwords
 * in the summary at the end). Development only: it uses the development
 * master key to remove the earlier trips.
 */
import { randomUUID } from 'node:crypto';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { zonedDateTimeToUtc, type ChatReaction, type ChatTarget } from '@trip-organizer/shared';
import { call, signIn, type Session } from './seed';
import { sceneSources, seedScenes, type SceneSource } from './seed-scenes';

const PARSE = process.env.PARSE_SERVER_URL ?? 'http://localhost:1337/parse';
const APP_ID = process.env.PARSE_APP_ID ?? 'trip-organizer';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const MASTER_KEY = process.env.PARSE_MASTER_KEY ?? 'dev-master-key-not-for-production';
const WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const TITLES = { damascus: 'Old Damascus days', aleppo: 'Old Aleppo days' };
/** Both cities keep Syria's time all year. */
const TZ = 'Asia/Damascus';
const ORGANIZER_PHONE = '+46 70 123 45 67';

if (process.env.NODE_ENV === 'production') throw new Error('The seed is for development only.');

/** The calendar date `offset` days from today, in Syria. */
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + offset * 24 * 3600_000));
const at = (date: string, time: string) => zonedDateTimeToUtc(date, time, TZ).toISOString();
const t = (text: string) => ({ default: text });
const pointer = (className: string, objectId: string) => ({
  __type: 'Pointer',
  className,
  objectId,
});

// --- Places ----------------------------------------------------------------------

type Geo = { lat: number; lng: number };
type Place = { name: string; address?: string; geo: Geo };
const place = (name: string, address: string | undefined, lat: number, lng: number): Place => ({
  name,
  ...(address ? { address } : {}),
  geo: { lat, lng },
});

const DAMASCUS: Geo = { lat: 33.5115, lng: 36.3066 };
const ALEPPO: Geo = { lat: 36.1993, lng: 37.1629 };

const old = 'Old City, Damascus';
const dm = {
  hotel: place('Beit Al Mamlouka', `Bab Touma, ${old}`, 33.5132, 36.315),
  babTouma: place('Bab Touma', old, 33.5134, 36.3166),
  babSharqi: place('Bab Sharqi', old, 33.5097, 36.3175),
  umayyad: place('Umayyad Mosque', old, DAMASCUS.lat, DAMASCUS.lng),
  saladin: place('Mausoleum of Saladin', old, 33.5122, 36.306),
  nawfara: place('Al-Nawfara café', `By the mosque’s east gate, ${old}`, 33.5117, 36.3082),
  hamidiyah: place('Souq al-Hamidiyah', old, 33.5112, 36.303),
  bakdash: place('Bakdash', `Souq al-Hamidiyah, ${old}`, 33.5113, 36.304),
  bzouriyeh: place('Souq al-Bzouriyeh', old, 33.51, 36.3072),
  azm: place('Azm Palace', old, 33.5099, 36.3069),
  khanAsad: place('Khan As’ad Pasha', `Souq al-Bzouriyeh, ${old}`, 33.5094, 36.3075),
  hammam: place('Hammam Nur al-Din', `Souq al-Bzouriyeh, ${old}`, 33.5098, 36.3077),
  straight: place('Straight Street (Souq Midhat Pasha)', old, 33.5094, 36.305),
  ananias: place('House of Saint Ananias', `Bab Touma, ${old}`, 33.5114, 36.316),
  anbar: place('Maktab Anbar', old, 33.5088, 36.3093),
  nizam: place('Beit Nizam', old, 33.5083, 36.311),
  citadel: place('Citadel of Damascus', old, 33.5117, 36.3018),
  ruqayya: place('Sayyida Ruqayya Mosque', old, 33.5125, 36.3078),
  kisan: place('Bab Kisan and Saint Paul’s Chapel', old, 33.5075, 36.318),
  saruja: place('Souq Saruja', 'Saruja, Damascus', 33.5155, 36.298),
  naranj: place('Naranj', `Straight Street, ${old}`, 33.5092, 36.313),
  khawali: place('Al-Khawali', `Straight Street, ${old}`, 33.5096, 36.3062),
  beitJabri: place('Beit Jabri', old, 33.5105, 36.3088),
  abuAlEzz: place('Abu al-Ezz', `Souq al-Hamidiyah, ${old}`, 33.5111, 36.3036),
  museum: place(
    'National Museum of Damascus',
    'Shukri al-Quwatli Street, Damascus',
    33.5126,
    36.2903,
  ),
  takiyya: place('Takiyya Sulaymaniyya', 'Shukri al-Quwatli Street, Damascus', 33.5135, 36.2935),
  hejaz: place('Hejaz Railway Station', 'Hejaz Square, Damascus', 33.511, 36.2925),
  qasioun: place('Mount Qasioun viewpoint', undefined, 33.537, 36.283),
  zaynab: place('Sayyida Zaynab Shrine', 'Sayyida Zaynab, Rif Dimashq', 33.444, 36.341),
  maaloula: place('Maaloula: Mar Taqla', 'Maaloula, Rif Dimashq', 33.8458, 36.5475),
  marSarkis: place('Maaloula: Mar Sarkis', 'Maaloula, Rif Dimashq', 33.8434, 36.5426),
  saidnaya: place('Our Lady of Saidnaya', 'Saidnaya, Rif Dimashq', 33.6958, 36.3769),
  bosra: place('Roman theatre of Bosra', 'Bosra, Daraa', 32.5177, 36.4815),
  bloudan: place('Bloudan', 'Bloudan, Rif Dimashq', 33.73, 36.13),
  zabadani: place('Zabadani', 'Zabadani, Rif Dimashq', 33.7247, 36.0972),
  airport: place('Damascus International Airport', undefined, 33.4114, 36.5156),
};

const ao = 'Old City, Aleppo';
const al = {
  baron: place('Baron Hotel', 'Baron Street, Aleppo', 36.2063, 37.1516),
  babFaraj: place('Bab al-Faraj clock tower', 'Bab al-Faraj, Aleppo', 36.204, 37.1525),
  citadel: place('Citadel of Aleppo', ao, ALEPPO.lat, ALEPPO.lng),
  yalbougha: place('Hammam Yalbougha an-Nasri', ao, 36.1985, 37.1605),
  greatMosque: place('Great Mosque of Aleppo', ao, 36.199, 37.1568),
  souq: place('Al-Madina Souq', ao, 36.1988, 37.159),
  khanWazir: place('Khan al-Wazir', ao, 36.1995, 37.1597),
  khanSaboun: place('Khan al-Saboun', ao, 36.1985, 37.1582),
  jdeideh: place('Al-Jdeideh', 'Al-Jdeideh, Aleppo', 36.204, 37.156),
  ghazaleh: place('Beit Ghazaleh', 'Al-Jdeideh, Aleppo', 36.2045, 37.155),
  fortyMartyrs: place('Forty Martyrs Cathedral', 'Al-Jdeideh, Aleppo', 36.2047, 37.1567),
  beitWakil: place('Beit Wakil', 'Al-Jdeideh, Aleppo', 36.2042, 37.1562),
  sissi: place('Sissi House', 'Al-Jdeideh, Aleppo', 36.2044, 37.1557),
  yasmeen: place('Yasmeen House', 'Al-Jdeideh, Aleppo', 36.2038, 37.1565),
  museum: place('National Museum of Aleppo', 'Baron Street, Aleppo', 36.206, 37.149),
  bimaristan: place('Bimaristan Arghun al-Kamili', ao, 36.1955, 37.159),
  babAntakya: place('Bab Antakya', ao, 36.1985, 37.151),
  firdaws: place('Al-Firdaws Madrasa', 'Al-Firdaws, Aleppo', 36.19, 37.154),
  park: place('Public Park', 'Aziziyeh, Aleppo', 36.2105, 37.146),
  simeon: place('Church of Saint Simeon', 'Qal’at Sim’an, Aleppo', 36.3343, 36.844),
  hama: place('Norias of Hama', 'Hama', 35.1375, 36.752),
  hamaAzm: place('Azm Palace of Hama', 'Hama', 35.1335, 36.7545),
  serjilla: place('Serjilla', 'Dead Cities, Idlib', 35.666, 36.577),
  bara: place('Al-Bara', 'Dead Cities, Idlib', 35.68, 36.544),
  damascus: place('Damascus', undefined, DAMASCUS.lat, DAMASCUS.lng),
};

// --- Plan steps ---------------------------------------------------------------------

/** A step of the plan, laid on its date. */
type Make = (date: string) => Record<string, unknown>;
type Idea = [id: string, title: string, minutes: number, place?: Place];

const meet =
  (time: string, title: string, where: Place, note: string, instructions: string): Make =>
  (date) => ({
    type: 'gathering',
    title: t(title),
    startAt: at(date, time),
    location: { ...where, directionsNote: note },
    config: { instructions: t(instructions), organizerPhone: ORGANIZER_PHONE },
  });
const visit =
  (from: string, to: string, title: string, art: string, where: Place, body: string): Make =>
  (date) => ({
    type: 'custom',
    title: t(title),
    art,
    startAt: at(date, from),
    endAt: at(date, to),
    location: where,
    config: { body: t(body) },
  });
const meal =
  (
    kind: 'lunch' | 'dinner',
    from: string,
    to: string,
    title: string,
    where: Place,
    art?: string,
  ): Make =>
  (date) => ({
    type: 'meal',
    title: t(title),
    ...(art ? { art } : {}),
    startAt: at(date, from),
    endAt: at(date, to),
    location: where,
    config: { mealKind: kind, menuMode: 'set', askDrinks: false, kitchenNotes: true, courses: [] },
  });
const free =
  (from: string, to: string, title: string, where: Place, ideas: Idea[]): Make =>
  (date) => ({
    type: 'free_time',
    title: t(title),
    startAt: at(date, from),
    endAt: at(date, to),
    location: where,
    config: {
      memberPods: true,
      suggestions: ideas.map(([id, title, minutes, where]) => ({
        id,
        title: t(title),
        durationMinutes: minutes,
        difficulty: 'easy',
        ...(where ? { place: where } : {}),
      })),
    },
  });
const ride =
  (from: string, to: string, title: string, mode: 'bus' | 'coach', a: Place, b: Place): Make =>
  (date) => ({
    type: 'transport',
    title: t(title),
    startAt: at(date, from),
    endAt: at(date, to),
    location: a,
    config: { mode, from: a, to: b },
  });
/** A briefing; with `ack`, members confirm it by `ack.due` (an instant). */
const brief =
  (
    time: string,
    title: string,
    where: Place,
    body: string,
    ack?: { label: string; due: string },
  ): Make =>
  (date) => ({
    type: 'briefing',
    title: t(title),
    startAt: at(date, time),
    ...(ack ? { choiceDeadline: ack.due } : {}),
    location: where,
    config: {
      body: t(body),
      requireAck: Boolean(ack),
      ...(ack ? { ackLabel: t(ack.label) } : {}),
    },
  });

/** Saves a plan day by day from `firstDay` (days from today); returns step ids by title. */
async function lay(
  tripId: string,
  organizer: Session,
  firstDay: number,
  plan: Make[][],
): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const [i, steps] of plan.entries()) {
    for (const make of steps) {
      const activity = make(day(firstDay + i));
      const { activityId } = await call<{ activityId: string }>(
        'saveActivity',
        { tripId, ...activity },
        organizer,
      );
      ids.set((activity.title as { default: string }).default, activityId);
    }
  }
  return ids;
}

/** Day 6 of 14 is today. */
const DAMASCUS_FROM = -5;

const damascusPlan = (): Make[][] => [
  // 1
  [
    meet(
      '14:00',
      'We meet at Beit Al Mamlouka',
      dm.hotel,
      'In the courtyard, by the fountain',
      'Welcome! Rooms are ready; tea is in the courtyard at 14:00.',
    ),
    visit(
      '16:00',
      '17:30',
      'First walk: Bab Touma to Bab Sharqi',
      'walk',
      dm.babSharqi,
      'Through the Christian quarter’s lanes to the Roman gate at the end of Straight Street.',
    ),
    meal('dinner', '19:30', '22:00', 'Welcome dinner at Naranj', dm.naranj),
  ],
  // 2
  [
    brief(
      '09:30',
      'Visiting mosques',
      dm.umayyad,
      'Shoulders and knees covered; women also cover their hair (cloaks are lent at the entrance). Shoes come off at the door: bring a bag for them.',
    ),
    visit(
      '10:00',
      '12:00',
      'The Umayyad Mosque',
      'camera',
      dm.umayyad,
      'One of the oldest great mosques: the golden mosaics of the courtyard, the prayer hall and the shrine of John the Baptist.',
    ),
    visit(
      '12:00',
      '12:30',
      'Mausoleum of Saladin',
      'pin',
      dm.saladin,
      'In the little garden by the mosque’s north wall.',
    ),
    meal('lunch', '13:00', '14:30', 'Lunch at Al-Khawali', dm.khawali),
    free('15:00', '17:00', 'Free time in Souq al-Hamidiyah', dm.hamidiyah, [
      ['bakdash', 'Ice cream with pistachios at Bakdash', 30, dm.bakdash],
      ['roman', 'The Roman columns at the souq’s end', 20],
      ['silk', 'Silk and brocade shops', 60],
    ]),
    visit(
      '17:30',
      '19:00',
      'Tea and a storyteller at Al-Nawfara',
      'coffee',
      dm.nawfara,
      'The old café below the mosque’s east steps, where the hakawati reads tales in the evening.',
    ),
  ],
  // 3
  [
    visit(
      '10:00',
      '11:30',
      'Azm Palace',
      'museum',
      dm.azm,
      'The Ottoman governor’s palace: striped stone courtyards, fountains and the museum of popular traditions.',
    ),
    visit(
      '11:30',
      '12:30',
      'Khan As’ad Pasha',
      'camera',
      dm.khanAsad,
      'The great caravanserai of black and white stone, under nine domes.',
    ),
    visit(
      '12:30',
      '13:30',
      'Spices in Souq al-Bzouriyeh',
      'shopping',
      dm.bzouriyeh,
      'Spices, rose water, sweets and soap, in the souq that runs south from the mosque.',
    ),
    meal('lunch', '13:30', '15:00', 'Lunch at Abu al-Ezz', dm.abuAlEzz),
    visit(
      '16:00',
      '17:30',
      'Hammam Nur al-Din',
      'spa',
      dm.hammam,
      'A twelfth-century bathhouse, still steaming. Towels are provided.',
    ),
  ],
  // 4
  [
    visit(
      '10:00',
      '12:30',
      'Along Straight Street',
      'walk',
      dm.straight,
      'The Via Recta of the Romans, now Souq Midhat Pasha: cloth, copper and the Roman arch.',
    ),
    visit(
      '12:30',
      '13:15',
      'House of Saint Ananias',
      'camera',
      dm.ananias,
      'The underground chapel where, by tradition, Saul of Tarsus was baptised.',
    ),
    meal('lunch', '13:30', '15:00', 'Lunch in the hotel courtyard', dm.hotel),
    visit(
      '15:30',
      '17:30',
      'Maktab Anbar and Beit Nizam',
      'museum',
      dm.anbar,
      'Two of the old city’s great houses: carved wood, painted ceilings and courtyards of citrus trees.',
    ),
  ],
  // 5: Maaloula and Saidnaya
  [
    ride('08:30', '09:30', 'Coach to Maaloula', 'coach', dm.hotel, dm.maaloula),
    visit(
      '09:30',
      '11:00',
      'Maaloula: Mar Taqla',
      'camera',
      dm.maaloula,
      'The village in the cliffs where Western Aramaic is still spoken, and Saint Thecla’s convent in its gorge.',
    ),
    visit(
      '11:00',
      '12:00',
      'Maaloula: Mar Sarkis',
      'camera',
      dm.marSarkis,
      'One of the oldest churches still in use; the Lord’s Prayer is said for us in Aramaic.',
    ),
    meal('lunch', '12:30', '14:00', 'Lunch in Maaloula', dm.maaloula),
    visit(
      '14:45',
      '16:00',
      'Our Lady of Saidnaya',
      'camera',
      dm.saidnaya,
      'The convent on its rock, a pilgrimage for Christians and Muslims alike.',
    ),
    ride('16:00', '17:00', 'Coach back to Damascus', 'coach', dm.saidnaya, dm.hotel),
  ],
  // 6: today
  [
    visit(
      '10:00',
      '12:00',
      'National Museum',
      'museum',
      dm.museum,
      'The painted synagogue of Dura-Europos and the first alphabet, from Ugarit.',
    ),
    visit(
      '12:00',
      '13:00',
      'Crafts market at Takiyya Sulaymaniyya',
      'shopping',
      dm.takiyya,
      'Inlaid wood, brocade and glass blown the old way, around Sinan’s mosque.',
    ),
    meal('lunch', '13:15', '14:30', 'Lunch by the Hejaz Railway Station', dm.hejaz),
    ride('16:30', '17:00', 'Minibus to Mount Qasioun', 'bus', dm.hotel, dm.qasioun),
    visit(
      '17:00',
      '18:30',
      'Sunset from Mount Qasioun',
      'binoculars',
      dm.qasioun,
      'The whole city below, the minarets lighting up one by one.',
    ),
    meal('dinner', '19:30', '21:30', 'Dinner at Beit Jabri', dm.beitJabri),
  ],
  // 7: Bosra
  [
    ride('08:00', '10:00', 'Coach to Bosra', 'coach', dm.hotel, dm.bosra),
    visit(
      '10:00',
      '12:30',
      'The Roman theatre of Bosra',
      'theatre',
      dm.bosra,
      'A whole Roman theatre in black basalt, kept inside the citadel built around it.',
    ),
    meal('lunch', '13:00', '14:30', 'Lunch in Bosra', dm.bosra),
    ride('14:30', '16:30', 'Coach back to Damascus', 'coach', dm.bosra, dm.hotel),
  ],
  // 8
  [
    visit(
      '10:00',
      '11:30',
      'Citadel of Damascus',
      'castle',
      dm.citadel,
      'The walls of Saladin’s and the Ayyubids’ citadel, at the head of Souq al-Hamidiyah.',
    ),
    visit(
      '11:45',
      '12:30',
      'Sayyida Ruqayya Mosque',
      'camera',
      dm.ruqayya,
      'Mirrored tiles and Persian domes, a few lanes from the Umayyad Mosque.',
    ),
    meal('lunch', '13:00', '14:30', 'Lunch at Al-Khawali', dm.khawali),
    visit(
      '16:00',
      '18:30',
      'Cooking class: kibbeh and fattoush',
      'workshop',
      dm.hotel,
      'With the hotel’s cook: kibbeh, fattoush and muhammara, eaten together afterwards.',
    ),
  ],
  // 9
  [
    free('10:00', '13:00', 'Free morning', dm.hamidiyah, [
      ['saruja', 'The Ottoman houses of Saruja', 90, dm.saruja],
      ['hejaz', 'The Hejaz Railway Station’s painted hall', 45, dm.hejaz],
      ['nawfara', 'Coffee at Al-Nawfara', 45, dm.nawfara],
    ]),
    visit(
      '14:30',
      '16:30',
      'Brocade looms in the old city',
      'workshop',
      dm.bzouriyeh,
      'Damask silk woven on the old looms, and the glass blowers next door.',
    ),
    meal('dinner', '19:30', '22:00', 'Dinner and oud music at Naranj', dm.naranj),
  ],
  // 10: Zabadani valley
  [
    ride('09:00', '10:15', 'Coach to Bloudan', 'coach', dm.hotel, dm.bloudan),
    visit(
      '10:15',
      '12:30',
      'A walk above Bloudan',
      'hiking',
      dm.bloudan,
      'The mountain village above the Zabadani valley, cool and green; snow on the peaks in winter.',
    ),
    meal('lunch', '13:00', '14:30', 'Lunch in Zabadani', dm.zabadani),
    ride('15:00', '16:30', 'Coach back to Damascus', 'coach', dm.zabadani, dm.hotel),
  ],
  // 11
  [
    visit(
      '10:00',
      '12:00',
      'Sayyida Zaynab Shrine',
      'camera',
      dm.zaynab,
      'The gold-domed shrine south of the city, busy with pilgrims. The same dress code as in the mosques.',
    ),
    meal('lunch', '13:00', '14:30', 'Lunch in the old city', dm.khawali),
    free('15:00', '17:30', 'Free afternoon in the souqs', dm.hamidiyah, [
      ['presents', 'Presents: soap, spices, inlaid boxes', 90, dm.bzouriyeh],
      ['bakdash', 'One more ice cream at Bakdash', 30, dm.bakdash],
    ]),
  ],
  // 12
  [
    visit(
      '10:00',
      '11:30',
      'Bab Kisan and Saint Paul’s Chapel',
      'camera',
      dm.kisan,
      'The gate in the walls where, by tradition, Paul was let down in a basket.',
    ),
    meal('lunch', '12:30', '14:00', 'Lunch in the hotel courtyard', dm.hotel),
    free('14:00', '17:30', 'Last presents', dm.hamidiyah, [
      ['souq', 'Souq al-Hamidiyah, one last time', 90, dm.hamidiyah],
      ['tea', 'Tea at Al-Nawfara', 45, dm.nawfara],
    ]),
    meal('dinner', '19:30', '22:30', 'Farewell dinner at Naranj', dm.naranj),
  ],
  // 13
  [
    free('10:00', '12:30', 'Free morning', dm.hotel, [
      ['umayyad', 'The Umayyad Mosque at its quietest', 60, dm.umayyad],
      ['pack', 'Pack, and a last coffee', 60],
    ]),
    meal('lunch', '13:00', '14:30', 'Last lunch in the old city', dm.beitJabri),
    visit(
      '17:00',
      '18:30',
      'A last tea at Al-Nawfara',
      'coffee',
      dm.nawfara,
      'Where we started our first evening: one more story from the hakawati.',
    ),
  ],
  // 14
  [
    // Confirmed by the evening before, so its to-do is still open whenever the seed runs.
    brief(
      '09:00',
      'Flying home',
      dm.hotel,
      'Check out by 09:30 and leave your bags in the lobby. Passports in your hand luggage: the coach leaves at 10:00 sharp.',
      { label: 'I know when and where to be', due: at(day(DAMASCUS_FROM + 12), '20:00') },
    ),
    ride('10:00', '11:00', 'Coach to the airport', 'coach', dm.hotel, dm.airport),
  ],
];

const ALEPPO_FROM = 17;

const aleppoPlan = (): Make[][] => [
  // 1
  [
    meet(
      '11:00',
      'We meet at the Baron Hotel',
      al.baron,
      'In the lobby',
      'In the lobby. Rooms are ready from 14:00; leave your bags at the desk.',
    ),
    // Lunch with a choice of dishes, made below.
    () => ({}),
    visit(
      '15:00',
      '17:00',
      'First walk: Bab al-Faraj to the citadel',
      'walk',
      al.babFaraj,
      'From the clock tower through the old city to the citadel’s moat.',
    ),
    meal('dinner', '19:30', '21:30', 'Welcome dinner at the Baron Hotel', al.baron),
  ],
  // 2
  [
    visit(
      '09:30',
      '12:30',
      'The Citadel of Aleppo',
      'castle',
      al.citadel,
      'Over the bridge and through the great gate, up to the throne hall and the view over the whole city.',
    ),
    meal('lunch', '13:00', '14:30', 'Lunch below the citadel', al.yalbougha),
    visit(
      '15:00',
      '16:30',
      'Hammam Yalbougha an-Nasri',
      'spa',
      al.yalbougha,
      'The Mamluk bathhouse facing the citadel. Towels are provided.',
    ),
  ],
  // 3
  [
    visit(
      '09:30',
      '11:00',
      'The Great Mosque of Aleppo',
      'camera',
      al.greatMosque,
      'Its courtyard of black and white stone, and the minaret rebuilt stone by stone. Same dress code as in Damascus.',
    ),
    free('11:00', '14:00', 'Free time in Al-Madina Souq', al.souq, [
      ['attarin', 'Souq al-Attarin: spices and perfumes', 60],
      ['harir', 'Souq Khan al-Harir: silk and scarves', 60],
      ['sweets', 'Pistachio sweets for the road', 30],
    ]),
    visit(
      '14:30',
      '15:30',
      'Khan al-Wazir',
      'camera',
      al.khanWazir,
      'The caravanserai’s carved gate and courtyard.',
    ),
    visit(
      '15:30',
      '16:30',
      'Khan al-Saboun',
      'shopping',
      al.khanSaboun,
      'The khan of the soap makers: Aleppo’s laurel soap, cut and stamped by hand.',
    ),
  ],
  // 4
  [
    visit(
      '10:00',
      '12:00',
      'A morning in Al-Jdeideh',
      'walk',
      al.jdeideh,
      'The old Christian quarter: lanes of carved doors and courtyard houses.',
    ),
    visit(
      '12:00',
      '13:00',
      'Beit Ghazaleh',
      'museum',
      al.ghazaleh,
      'The great house of Al-Jdeideh, its walls carved and painted.',
    ),
    meal('lunch', '13:30', '15:00', 'Lunch at Sissi House', al.sissi),
    visit(
      '15:30',
      '16:30',
      'Forty Martyrs Cathedral',
      'camera',
      al.fortyMartyrs,
      'The Armenian cathedral of Al-Jdeideh and its icons.',
    ),
  ],
  // 5: Saint Simeon
  [
    ride('08:30', '09:30', 'Coach to Qal’at Sim’an', 'coach', al.baron, al.simeon),
    visit(
      '09:30',
      '12:30',
      'The Church of Saint Simeon',
      'camera',
      al.simeon,
      'Four basilicas around the stump of the pillar the saint lived on for 37 years.',
    ),
    meal('lunch', '12:30', '14:00', 'Picnic among the ruins', al.simeon, 'picnic'),
    ride('14:30', '15:30', 'Coach back to Aleppo', 'coach', al.simeon, al.baron),
  ],
  // 6
  [
    visit(
      '10:00',
      '12:30',
      'National Museum of Aleppo',
      'museum',
      al.museum,
      'The basalt giants of Tell Halaf at the door, and the treasures of Mari and Ebla inside.',
    ),
    meal('lunch', '13:00', '14:30', 'Lunch at Yasmeen House', al.yasmeen),
    visit(
      '15:00',
      '16:30',
      'Bimaristan Arghun al-Kamili',
      'museum',
      al.bimaristan,
      'A medieval hospital where music and running water were part of the cure.',
    ),
  ],
  // 7
  [
    visit(
      '10:00',
      '13:00',
      'Cooking class: kebab karaz and muhammara',
      'workshop',
      al.beitWakil,
      'Aleppo’s cherry kebab and red-pepper muhammara, eaten together afterwards.',
    ),
    free('14:00', '17:30', 'Free afternoon', al.souq, [
      ['park', 'A walk in the Public Park', 60, al.park],
      ['souq', 'Back to the souq', 90, al.souq],
    ]),
  ],
  // 8: Hama
  [
    ride('08:00', '10:30', 'Coach to Hama', 'coach', al.baron, al.hama),
    visit(
      '10:30',
      '12:30',
      'The norias of Hama',
      'camera',
      al.hama,
      'The great wooden water wheels groaning on the Orontes.',
    ),
    meal('lunch', '13:00', '14:30', 'Lunch by the Orontes', al.hama),
    visit(
      '14:30',
      '15:30',
      'Azm Palace of Hama',
      'museum',
      al.hamaAzm,
      'The Azm family’s other palace, smaller and quieter than Damascus’s.',
    ),
    ride('16:00', '18:30', 'Coach back to Aleppo', 'coach', al.hama, al.baron),
  ],
  // 9
  [
    free('10:00', '13:00', 'Free morning', al.souq, [
      ['museum', 'Back to the museum', 90, al.museum],
      ['ghazaleh', 'Al-Jdeideh’s lanes', 60, al.jdeideh],
    ]),
    visit(
      '15:00',
      '17:00',
      'Bab Antakya and the old walls',
      'walk',
      al.babAntakya,
      'The Antioch Gate, where the caravans came in, and the walls toward Bab Qinnasrin.',
    ),
    meal('dinner', '19:30', '22:00', 'Dinner and music in Al-Jdeideh', al.beitWakil),
  ],
  // 10: the Dead Cities
  [
    ride('08:00', '09:30', 'Coach to the Dead Cities', 'coach', al.baron, al.serjilla),
    visit(
      '09:30',
      '12:00',
      'Serjilla',
      'hiking',
      al.serjilla,
      'A whole Byzantine village of stone, its bathhouse, tavern and houses still standing.',
    ),
    meal('lunch', '12:30', '13:30', 'Picnic at Serjilla', al.serjilla, 'picnic'),
    visit(
      '14:00',
      '15:30',
      'Al-Bara',
      'camera',
      al.bara,
      'Pyramid-roofed tombs among the olive groves.',
    ),
    ride('15:30', '17:00', 'Coach back to Aleppo', 'coach', al.bara, al.baron),
  ],
  // 11
  [
    visit(
      '10:00',
      '11:30',
      'Al-Firdaws Madrasa',
      'camera',
      al.firdaws,
      'The Ayyubid school of “paradise” south of the old city, with its pool and courtyard.',
    ),
    meal('lunch', '12:30', '14:00', 'Lunch at Yasmeen House', al.yasmeen),
    free('14:30', '17:30', 'Sweets and pistachios', al.souq, [
      ['sweets', 'Pistachio sweets and Aleppo pepper', 60],
      ['soap', 'More laurel soap', 30, al.khanSaboun],
    ]),
  ],
  // 12
  [
    visit(
      '10:00',
      '11:30',
      'Morning in the Public Park',
      'walk',
      al.park,
      'Aleppo’s old park by the Quweiq river.',
    ),
    meal('lunch', '12:30', '14:00', 'Lunch in Al-Jdeideh', al.sissi),
    visit(
      '15:00',
      '16:30',
      'Soap makers at work',
      'workshop',
      al.khanSaboun,
      'Olive and laurel oil boiled, poured, cut and stacked to dry for years.',
    ),
    meal('dinner', '19:30', '22:30', 'Farewell dinner at Beit Wakil', al.beitWakil),
  ],
  // 13
  [
    free('10:00', '13:00', 'A last morning in the souq', al.souq, [
      ['presents', 'Last presents', 90, al.souq],
      ['citadel', 'One more look from the citadel', 60, al.citadel],
    ]),
    meal('lunch', '13:30', '15:00', 'Last lunch at the Baron Hotel', al.baron),
  ],
  // 14
  [
    brief(
      '09:30',
      'Going home',
      al.baron,
      'Check out by 10:30; the coach to Damascus leaves from the hotel at 11:00.',
      { label: 'I know when and where to be', due: at(day(ALEPPO_FROM + 12), '20:00') },
    ),
    ride('11:00', '16:00', 'Coach back to Damascus', 'coach', al.baron, al.damascus),
  ],
];

// --- Earlier runs -------------------------------------------------------------

async function master<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`${PARSE}${path}`, {
    method,
    headers: {
      'X-Parse-Application-Id': APP_ID,
      'X-Parse-Master-Key': MASTER_KEY,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(`${method} ${path}: ${json.error ?? res.status}`);
  return json;
}

/**
 * Removes the trips an earlier run made (Olivia's, by their titles) with
 * everything on them, as `seed-guide.ts` does, so a run replaces them with
 * freshly dated ones. Scene sets stay: the next trip uses them again.
 */
async function removeEarlierRuns(organizer: Session): Promise<number> {
  const where = (q: unknown) => `where=${encodeURIComponent(JSON.stringify(q))}`;
  const { results: trips } = await master<{ results: { objectId: string }[] }>(
    `/classes/Trip?${where({
      owner: pointer('_User', organizer.userId),
      'title.default': { $in: Object.values(TITLES) },
    })}&keys=objectId&limit=100`,
  );
  if (!trips.length) return 0;
  const tripPointers = trips.map((trip) => pointer('Trip', trip.objectId));
  const { results: schemas } = await master<{
    results: {
      className: string;
      fields: Record<string, { type: string; targetClass?: string }>;
    }[];
  }>('/schemas');
  for (const schema of schemas) {
    if (schema.fields.trip?.type !== 'Pointer' || schema.fields.trip.targetClass !== 'Trip')
      continue;
    for (;;) {
      const { results } = await master<{ results: { objectId: string }[] }>(
        `/classes/${schema.className}?${where({ trip: { $in: tripPointers } })}&limit=500&keys=objectId`,
      );
      if (!results.length) break;
      await master('/batch', 'POST', {
        requests: results.map((r) => ({
          method: 'DELETE',
          path: `/parse/classes/${schema.className}/${r.objectId}`,
        })),
      });
    }
  }
  for (const { objectId } of trips) {
    const { results: roles } = await master<{ results: { objectId: string }[] }>(
      `/roles?${where({ name: { $regex: `^trip_${objectId}_` } })}&limit=100`,
    );
    for (const role of roles) await master(`/roles/${role.objectId}`, 'DELETE');
    await master(`/classes/Trip/${objectId}`, 'DELETE');
  }
  return trips.length;
}

// --- Mailpit: invitations ----------------------------------------------------

/** The newest email to an address, so the next invitation is told apart from older ones. */
async function newestMail(email: string): Promise<string | null> {
  const search = (await fetch(
    `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`,
  ).then((r) => r.json())) as { messages?: { ID: string }[] };
  return search.messages?.[0]?.ID ?? null;
}

/** The invitation token in the first email to an address newer than `mark`. */
async function invitationToken(email: string, mark: string | null): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const search = (await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=5`,
    ).then((r) => r.json())) as { messages?: { ID: string }[] };
    for (const message of search.messages ?? []) {
      if (message.ID === mark) break;
      const full = (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`).then((r) =>
        r.json(),
      )) as { Text?: string };
      const token = full.Text?.match(/\/invite\/([A-Za-z0-9_-]{43})/)?.[1];
      if (token) return token;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No new invitation email for ${email} in Mailpit.`);
}

// --- Trips and members ---------------------------------------------------------

async function createTrip(
  organizer: Session,
  trip: { title: string; emoji: string; from: number; days: number; city: string; geo: Geo },
): Promise<string> {
  const { tripId } = await call<{ tripId: string }>(
    'createTrip',
    {
      title: t(trip.title),
      startDate: day(trip.from),
      endDate: day(trip.from + trip.days - 1),
      timeZone: TZ,
      theme: { id: 'archipelago', mode: 'auto' },
      emoji: trip.emoji,
      destination: { name: trip.city, kind: 'city', geo: trip.geo },
    },
    organizer,
  );
  await call(
    'updateTrip',
    {
      tripId,
      settings: {
        memberPods: true,
        currency: 'SYP',
        contacts: [{ name: 'Olivia Organizer', phone: ORGANIZER_PHONE, role: 'Organizer' }],
      },
    },
    organizer,
  );
  return tripId;
}

/** Invites people in a role; each accepts from their email and gives consent. Returns their member ids. */
async function enroll(
  tripId: string,
  organizer: Session,
  people: Session[],
  role: 'member' | 'co_organizer' = 'member',
): Promise<Map<Session, string>> {
  const marks = new Map<Session, string | null>();
  for (const person of people) marks.set(person, await newestMail(person.email));
  await call(
    'inviteMembers',
    { tripId, emails: people.map((p) => p.email), role, locale: 'en' },
    organizer,
  );
  const ids = new Map<Session, string>();
  for (const person of people) {
    const token = await invitationToken(person.email, marks.get(person)!);
    const { status } = await call<{ status: string }>('acceptInvitation', { token }, person);
    if (status !== 'accepted') throw new Error(`${person.email}: invitation ${status}`);
    await call(
      'setConsent',
      {
        tripId,
        organizers: true,
        partners: true,
        partnerNames: false,
        shareEmergencyContact: true,
      },
      person,
    );
    ids.set(person, await memberIdOf(tripId, person));
  }
  return ids;
}

/** A person's own TripMember row on a trip. */
async function memberIdOf(tripId: string, who: Session): Promise<string> {
  const where = { trip: pointer('Trip', tripId), user: pointer('_User', who.userId) };
  const res = (await fetch(
    `${PARSE}/classes/TripMember?where=${encodeURIComponent(JSON.stringify(where))}&keys=objectId`,
    { headers: { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Session-Token': who.session } },
  ).then((r) => r.json())) as { results?: { objectId: string }[] };
  const id = res.results?.[0]?.objectId;
  if (!id) throw new Error(`${who.email} is not on trip ${tripId}.`);
  return id;
}

/** The to-do an activity made for its module (an acknowledgement, a choice). */
async function actionFor(organizer: Session, activityId: string, moduleKey: string) {
  const where = { activity: pointer('Activity', activityId), moduleKey };
  const res = (await fetch(
    `${PARSE}/classes/Action?where=${encodeURIComponent(JSON.stringify(where))}&keys=objectId`,
    { headers: { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Session-Token': organizer.session } },
  ).then((r) => r.json())) as { results?: { objectId: string }[] };
  const id = res.results?.[0]?.objectId;
  if (!id) throw new Error(`No ${moduleKey} to-do for activity ${activityId}.`);
  return id;
}

// --- Chat ----------------------------------------------------------------------

const GROUP: ChatTarget = { kind: 'trip' };
const TO_ORGANIZERS: ChatTarget = { kind: 'organizers' };

/** A chat for one trip: say something, reply, react, edit, delete, pin. */
function chat(tripId: string) {
  const say = (who: Session, text: string, to: ChatTarget = GROUP, replyToId?: string) =>
    call<{ messageId: string }>(
      'sendChatMessage',
      {
        tripId,
        to,
        text,
        clientId: `seed${randomUUID().replaceAll('-', '')}`,
        ...(replyToId ? { replyToId } : {}),
      },
      who,
    ).then((r) => r.messageId);
  return {
    say,
    reply: (who: Session, to: string, text: string, target: ChatTarget = GROUP) =>
      say(who, text, target, to),
    react: async (messageId: string, reactions: [Session, ChatReaction][]) => {
      for (const [who, reaction] of reactions)
        await call('reactToChatMessage', { messageId, reaction, on: true }, who);
    },
    edit: (who: Session, messageId: string, text: string) =>
      call('editChatMessage', { messageId, text }, who),
    remove: (who: Session, messageId: string) => call('deleteChatMessage', { messageId }, who),
    pin: (who: Session, messageId: string) =>
      call('pinChatMessage', { messageId, pinned: true }, who),
  };
}

// --- The trips -----------------------------------------------------------------

type Cast = Record<
  | 'olivia'
  | 'ali'
  | 'sara'
  | 'yusuf'
  | 'elin'
  | 'layla'
  | 'johan'
  | 'amira'
  | 'erik'
  | 'maja'
  | 'omar'
  | 'linnea',
  Session
>;

async function oldDamascus(c: Cast): Promise<string> {
  const { olivia } = c;
  const tripId = await createTrip(olivia, {
    title: TITLES.damascus,
    emoji: '🕌',
    from: DAMASCUS_FROM,
    days: 14,
    city: 'Damascus',
    geo: DAMASCUS,
  });
  const steps = await lay(tripId, olivia, DAMASCUS_FROM, damascusPlan());

  console.log('  Members joining…');
  await enroll(tripId, olivia, [c.erik], 'co_organizer');
  const ids = await enroll(tripId, olivia, [
    c.ali,
    c.sara,
    c.yusuf,
    c.elin,
    c.layla,
    c.amira,
    c.omar,
  ]);
  const ack = await actionFor(olivia, steps.get('Flying home')!, 'ack');
  for (const who of [c.ali, c.sara, c.yusuf])
    await call('completeAction', { actionId: ack, value: {} }, who);

  console.log('  Chatting…');
  const { say, reply, react, edit, remove, pin } = chat(tripId);
  const welcome = await say(
    olivia,
    'Welcome to Damascus, everyone! 🕌 This group chat is for all of us. For anything private, open your line to the organizers: only Erik and I read it.',
  );
  await pin(olivia, welcome);
  const maaloula = await say(
    c.ali,
    'Maaloula yesterday was unreal. Hearing the Lord’s Prayer in Aramaic gave me goosebumps 😍',
  );
  await react(maaloula, [
    [c.sara, 'love'],
    [c.amira, 'like'],
    [c.yusuf, 'like'],
  ]);
  const cards = await say(c.layla, 'Does anyone know if the shops in the souq take cards?');
  const cash = await reply(
    c.erik,
    cards,
    'Mostly cash. There’s an exchange office at the start of Souq al-Hamidiyah, by the citadel.',
  );
  await react(cash, [[c.layla, 'thanks']]);
  const iceCream = await say(c.yusuf, 'Who’s up for ice cream at Bakdash after lunch? 🍨');
  await react(iceCream, [
    [c.amira, 'party'],
    [c.ali, 'like'],
    [c.omar, 'like'],
  ]);
  const meet = await reply(c.amira, iceCream, 'Me! Meet at the Hejaz station at 14:30?');
  await edit(c.amira, meet, 'Me! Meet at the entrance to Bakdash at 14:45?');
  const wrong = await say(c.sara, 'Wrong chat, sorry!');
  await remove(c.sara, wrong);
  const bus = await say(c.omar, 'The sunset bus leaves at 16:30 from the hotel, right?');
  await reply(
    olivia,
    bus,
    'Yes, 16:30 sharp from the hotel door. Bring a warm layer: it’s windy up on Qasioun.',
  );

  const aliLine = { kind: 'organizers', memberId: ids.get(c.ali)! } as const;
  await say(
    c.ali,
    'Hi! I’m allergic to tree nuts. Could you check tonight’s dinner for pistachio? 🥜',
    TO_ORGANIZERS,
  );
  await say(
    olivia,
    'Of course. I’ve asked Beit Jabri: they’ll make yours without nuts, and the waiter will know your name.',
    aliLine,
  );
  await say(c.ali, 'Thank you so much 🙏', TO_ORGANIZERS);
  await say(
    c.layla,
    'I’m feeling a bit tired today. Is it OK if I skip the sunset and rest at the hotel?',
    TO_ORGANIZERS,
  );
  await say(
    c.erik,
    'Of course, rest well. I’ll knock on your door when we’re back, around 19:00.',
    {
      kind: 'organizers',
      memberId: ids.get(c.layla)!,
    },
  );
  await say(
    olivia,
    'Hi Elin, your passport copy for the airport transfer is still missing. Could you send it to me before we fly home?',
    { kind: 'organizers', memberId: ids.get(c.elin)! },
  );
  await say(
    c.amira,
    'Can I bring a friend who lives in Damascus to the farewell dinner?',
    TO_ORGANIZERS,
  );

  await seedScenes(olivia.session, tripId, sceneSources.damascus);
  return tripId;
}

async function oldAleppo(c: Cast): Promise<string> {
  const { olivia } = c;
  const tripId = await createTrip(olivia, {
    title: TITLES.aleppo,
    emoji: '🏰',
    from: ALEPPO_FROM,
    days: 14,
    city: 'Aleppo',
    geo: ALEPPO,
  });
  const choicesClose = at(day(ALEPPO_FROM - 3), '18:00');
  const plan = aleppoPlan();
  // The first day's lunch has a choice of dishes, with its own deadline.
  plan[0]![1] = (date) => ({
    type: 'meal',
    title: t('Lunch at Beit Wakil'),
    startAt: at(date, '13:00'),
    endAt: at(date, '14:30'),
    choiceDeadline: choicesClose,
    location: al.beitWakil,
    config: {
      mealKind: 'lunch',
      menuMode: 'choose',
      askDrinks: false,
      kitchenNotes: true,
      courses: [
        {
          id: 'main',
          title: t('Main course'),
          dishes: [
            {
              id: 'karaz',
              name: t('Cherry kebab (kebab karaz)'),
              allergens: [],
              diets: ['halal', 'gluten_free'],
            },
            {
              id: 'kibbeh',
              name: t('Kibbeh in yoghurt'),
              allergens: ['milk', 'cereals_gluten'],
              diets: ['halal'],
            },
            {
              id: 'yalanji',
              name: t('Vine leaves stuffed with rice'),
              allergens: [],
              diets: ['vegan', 'gluten_free'],
            },
          ],
        },
        {
          id: 'dessert',
          title: t('Dessert'),
          dishes: [
            {
              id: 'halawa',
              name: t('Halawet el-jibn'),
              allergens: ['milk', 'cereals_gluten'],
              diets: ['vegetarian'],
            },
            {
              id: 'maamoul',
              name: t('Pistachio maamoul'),
              allergens: ['tree_nuts', 'cereals_gluten'],
              diets: ['vegetarian'],
            },
            {
              id: 'fruit',
              name: t('Fresh fruit'),
              allergens: [],
              diets: ['vegan', 'gluten_free', 'lactose_free'],
            },
          ],
        },
      ],
    },
  });
  const steps = await lay(tripId, olivia, ALEPPO_FROM, plan);
  const { actionId: roomId } = await call<{ actionId: string }>(
    'saveAction',
    {
      tripId,
      kind: 'answer',
      title: t('Your room'),
      deadline: choicesClose,
      config: {
        fields: [
          {
            id: 'room',
            label: t('Room'),
            type: 'single',
            options: [
              { id: 'single', label: t('A single room') },
              { id: 'twin', label: t('Share a twin room') },
            ],
          },
        ],
      },
    },
    olivia,
  );

  console.log('  Members joining…');
  await enroll(tripId, olivia, [c.ali, c.layla, c.erik, c.maja, c.omar, c.linnea, c.johan]);
  const lunchId = steps.get('Lunch at Beit Wakil')!;
  const lunch: [Session, string, string][] = [
    [c.ali, 'karaz', 'fruit'],
    [c.omar, 'kibbeh', 'halawa'],
    [c.maja, 'yalanji', 'maamoul'],
  ];
  for (const [who, main, dessert] of lunch)
    await call('saveChoice', { activityId: lunchId, value: { dishes: { main, dessert } } }, who);
  for (const [who, room] of [
    [c.ali, 'single'],
    [c.maja, 'twin'],
    [c.linnea, 'twin'],
  ] as const)
    await call('completeAction', { actionId: roomId, value: { answers: { room } } }, who);

  console.log('  Chatting…');
  const { say, reply, react, pin } = chat(tripId);
  const welcome = await say(
    olivia,
    'Hi all, two weeks in Aleppo are coming up! Pack warm layers: January nights are cold, around 2 °C.',
  );
  await pin(olivia, welcome);
  const souq = await say(c.omar, 'Can’t wait to see the citadel 🏰 Will we have time in the souq?');
  await reply(
    olivia,
    souq,
    'Plenty! Day 3 starts in Al-Madina Souq, and there’s free time in it on several days after that.',
  );
  const room = await say(c.maja, 'Anyone want to share a twin room?');
  const me = await reply(c.linnea, room, 'Me! 🙋‍♀️');
  await react(me, [[c.maja, 'party']]);
  const soap = await say(c.ali, 'Tip: the laurel soap from Khan al-Saboun makes a great present.');
  await react(soap, [
    [c.erik, 'like'],
    [c.layla, 'love'],
  ]);

  const erikId = await memberIdOf(tripId, c.erik);
  await say(c.erik, 'I’m vegetarian: is the lunch at Beit Wakil OK for me?', TO_ORGANIZERS);
  await say(
    olivia,
    'Yes: the stuffed vine leaves are vegan, and so is the fruit. Choose them under the lunch step before the deadline.',
    { kind: 'organizers', memberId: erikId },
  );
  await say(
    c.johan,
    'I might reach the hotel late on the first day, around 13:00. Is that a problem?',
    TO_ORGANIZERS,
  );

  await seedScenes(olivia.session, tripId, sceneSources.aleppo);
  return tripId;
}

async function plates(source: SceneSource) {
  await access(join(source.dir, 'clear-day-summer.webp')).catch(() => {
    throw new Error(
      `No plates in ${source.dir}: npm run weather:plates -w @trip-organizer/web -- aleppo damascus`,
    );
  });
}

async function main() {
  await plates(sceneSources.damascus);
  await plates(sceneSources.aleppo);

  console.log('Signing in the test users through Keycloak…');
  const member = (n: number) => signIn(`member${n}@example.test`, 'member');
  const c: Cast = {
    olivia: await signIn('organizer@example.test', 'organizer'),
    ali: await member(1),
    sara: await member(2),
    yusuf: await member(3),
    elin: await member(4),
    layla: await member(5),
    johan: await member(6),
    amira: await member(7),
    erik: await member(8),
    maja: await member(10),
    omar: await member(11),
    linnea: await member(12),
  };

  const removed = await removeEarlierRuns(c.olivia);
  if (removed)
    console.log(`Removed ${removed} trip${removed === 1 ? '' : 's'} from an earlier run.`);

  console.log(`${TITLES.damascus} (under way, day 6 of 14)…`);
  const damascusId = await oldDamascus(c);
  console.log(`${TITLES.aleppo} (coming, 14 days)…`);
  const aleppoId = await oldAleppo(c);

  console.log(`
Trips ready.
  Under way: ${WEB}/en/trips/${damascusId}
  Coming:    ${WEB}/en/trips/${aleppoId}

  Organizer:     organizer@example.test / organizer (Olivia, owns both)
  Co-organizer:  member8@example.test / member (Erik, Damascus; a member in Aleppo)
  Members:       member1, 2, 3, 4, 5, 7, 11 (Damascus); member1, 5, 6, 10, 11, 12 (Aleppo)
                 @example.test / member
  Try the chat:  member1 (Ali) is on both trips with a private line in each;
                 member4 (Elin) has an unread message from Olivia;
                 Olivia has unanswered lines from member7 (Amira) and member6 (Johan).
  Emails:        ${MAILPIT}
`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
