import type { z } from 'zod';
import type { ActionAudience, ActionKind, Fallback } from '../schemas/action';
import type { PartnerType } from '../partners';
import {
  briefingConfigSchema,
  customConfigSchema,
  freeTimeConfigSchema,
  gatheringConfigSchema,
  mealChoiceSchema,
  mealConfigSchema,
  mealNeedsChoice,
  slotChoiceSchema,
  ticketedConfigSchema,
  transportConfigSchema,
  travelChoiceSchema,
  travelNeedsChoice,
  validateMealChoice,
  type BriefingConfig,
  type MealConfig,
  type TicketedConfig,
  type TransportConfig,
} from './configs';

/**
 * The module registry (docs/03-activity-modules.md#module-architecture).
 * Schemas and rules live here, shared by web and server; each app adds its
 * own UI or projection per module type. Phase 2 ships these seven.
 */
export const moduleTypes = [
  'gathering',
  'transport',
  'meal',
  'ticketed',
  'free_time',
  'briefing',
  'custom',
] as const;
export type ModuleType = (typeof moduleTypes)[number];

export const participationValues = ['everyone', 'opt_in'] as const;
export type Participation = (typeof participationValues)[number];

/** The choice kinds modules collect. One `Choice` per member, activity and kind. */
export const choiceKinds = ['menu', 'slot', 'travel'] as const;
export type ChoiceKind = (typeof choiceKinds)[number];

/** An action a module adds by itself, identified by `moduleKey` so saves can update it. */
export interface ModuleActionSpec {
  moduleKey: 'menu' | 'slot' | 'travel' | 'ack' | 'rsvp';
  kind: ActionKind;
  required: boolean;
  audience: ActionAudience;
  fallback: Fallback;
  choiceKind?: ChoiceKind;
}

export interface ModuleDefinition<Config = unknown> {
  type: ModuleType;
  version: number;
  configSchema: z.ZodType<Config>;
  choice?: { kind: ChoiceKind; schema: z.ZodType };
  capabilities: { location: boolean; choices: boolean; partnerPresets: PartnerType[] };
  /** Actions the module adds for a given config. */
  actions: (config: Config) => Omit<ModuleActionSpec, 'audience'>[];
}

function defineModule<Config>(definition: ModuleDefinition<Config>): ModuleDefinition<Config> {
  return definition;
}

const choose = (
  moduleKey: 'menu' | 'slot' | 'travel',
  choiceKind: ChoiceKind,
  defaultValue?: Record<string, unknown>,
): Omit<ModuleActionSpec, 'audience'> => ({
  moduleKey,
  kind: 'choose' as const,
  required: true,
  // With a default, members who have not chosen when choices close get it.
  fallback: defaultValue ? { type: 'default', defaultValue } : { type: 'keep_open' },
  choiceKind,
});

/** The meal's default choice, when it is still a valid choice for the menu. */
export function mealDefaultChoice(config: MealConfig) {
  const value = config.defaultChoice;
  return value && validateMealChoice(config, value) === null ? value : undefined;
}

/** The leg's default way, when it is still offered. Passengers get no car: they look for one. */
export function travelDefaultChoice(config: TransportConfig) {
  const way = config.travel.defaultWay;
  return way && config.travel[way] ? { way } : undefined;
}

export const modules = {
  gathering: defineModule({
    type: 'gathering',
    version: 1,
    configSchema: gatheringConfigSchema,
    capabilities: { location: true, choices: false, partnerPresets: ['transport'] },
    actions: () => [],
  }),
  transport: defineModule({
    type: 'transport',
    version: 1,
    configSchema: transportConfigSchema,
    choice: { kind: 'travel', schema: travelChoiceSchema },
    capabilities: { location: true, choices: true, partnerPresets: ['transport'] },
    actions: (config: TransportConfig) =>
      travelNeedsChoice(config) ? [choose('travel', 'travel', travelDefaultChoice(config))] : [],
  }),
  meal: defineModule({
    type: 'meal',
    version: 1,
    configSchema: mealConfigSchema,
    choice: { kind: 'menu', schema: mealChoiceSchema },
    capabilities: { location: true, choices: true, partnerPresets: ['restaurant'] },
    actions: (config: MealConfig) =>
      mealNeedsChoice(config) ? [choose('menu', 'menu', mealDefaultChoice(config))] : [],
  }),
  ticketed: defineModule({
    type: 'ticketed',
    version: 1,
    configSchema: ticketedConfigSchema,
    choice: { kind: 'slot', schema: slotChoiceSchema },
    capabilities: { location: true, choices: true, partnerPresets: ['spa'] },
    actions: (config: TicketedConfig) => (config.slots.length ? [choose('slot', 'slot')] : []),
  }),
  free_time: defineModule({
    type: 'free_time',
    version: 1,
    configSchema: freeTimeConfigSchema,
    capabilities: { location: true, choices: false, partnerPresets: ['guide'] },
    actions: () => [],
  }),
  briefing: defineModule({
    type: 'briefing',
    version: 1,
    configSchema: briefingConfigSchema,
    capabilities: { location: false, choices: false, partnerPresets: [] },
    actions: (config: BriefingConfig) =>
      config.requireAck
        ? [
            {
              moduleKey: 'ack' as const,
              kind: 'acknowledge' as const,
              required: true,
              fallback: { type: 'keep_open' as const },
            },
          ]
        : [],
  }),
  custom: defineModule({
    type: 'custom',
    version: 1,
    configSchema: customConfigSchema,
    capabilities: { location: true, choices: false, partnerPresets: ['other'] },
    actions: () => [],
  }),
} satisfies Record<ModuleType, unknown>;

export function getModule(type: ModuleType): ModuleDefinition<unknown> {
  return modules[type] as unknown as ModuleDefinition<unknown>;
}

export function isModuleType(value: unknown): value is ModuleType {
  return typeof value === 'string' && (moduleTypes as readonly string[]).includes(value);
}

/**
 * Every action an activity carries because of its module and participation.
 * An opt-in activity asks everyone to RSVP; its other actions ask only those
 * who said yes.
 */
export function moduleActionsFor(activity: {
  type: ModuleType;
  config: unknown;
  participation: Participation;
}): ModuleActionSpec[] {
  const mod = getModule(activity.type);
  const config = mod.configSchema.parse(activity.config);
  const optIn = activity.participation === 'opt_in';
  const specs: ModuleActionSpec[] = mod
    .actions(config)
    .map((spec) => ({ ...spec, audience: optIn ? 'participants' : 'everyone' }));
  if (optIn) {
    specs.unshift({
      moduleKey: 'rsvp',
      kind: 'rsvp',
      required: true,
      audience: 'everyone',
      fallback: { type: 'decline' },
    });
  }
  return specs;
}
