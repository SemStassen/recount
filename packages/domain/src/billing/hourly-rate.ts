import {
  CalendarDate,
  ClientId,
  makeEffectiveSchedule,
  ProjectId,
} from "@recount/kernel";
import type { EffectiveEntryStatus } from "@recount/kernel";
import {
  Array,
  BigDecimal,
  Duration,
  Equal,
  Option,
  Order,
  Record as EffectRecord,
  Schema,
} from "effect";

import { roundToCurrency } from "./currency.ts";
import type { CurrencyCode } from "./currency.ts";
import { MoneyAmount } from "./money-amount.ts";

export const HourlyRateAmount = MoneyAmount.pipe(
  Schema.brand("HourlyRateAmount")
);

export type HourlyRateAmount = typeof HourlyRateAmount.Type;

export const HourlyRateAmountFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(HourlyRateAmount)
);

export const HourlyRateTarget = Schema.TaggedUnion({
  Workspace: {},
  Client: { clientId: ClientId },
  Project: { projectId: ProjectId },
});

export type HourlyRateTarget = typeof HourlyRateTarget.Type;

export interface HourlyRateContext {
  readonly projectId: ProjectId | null;
  readonly clientId: ClientId | null;
}

interface ResolvedHourlyRate {
  readonly source: HourlyRateTarget;
  readonly amount: HourlyRateAmount;
}

const BaseHourlyRate = Schema.Struct({
  target: HourlyRateTarget,
  effectiveFrom: Schema.Null,
  amount: HourlyRateAmount,
});

const DatedHourlyRate = Schema.Struct({
  target: HourlyRateTarget,
  effectiveFrom: CalendarDate,
  /** Null on a dated row stops this target's rate from that day, so the next target up applies. */
  amount: Schema.NullOr(HourlyRateAmount),
});

export const HourlyRate = Schema.Union([
  BaseHourlyRate,
  DatedHourlyRate,
]).annotate({ identifier: "HourlyRate" });

export type HourlyRate = typeof HourlyRate.Type;

const hourlyRateSchedule = makeEffectiveSchedule<CalendarDate>(Order.String);

/**
 * Single source of truth for Hourly Rate precedence (`Workspace < Client < Project`).
 * Adding a new target tag forces placing both its priority here and its extractor in `targetFromContext`.
 */
const hourlyRateTargetPriority: Record<HourlyRateTarget["_tag"], number> = {
  Workspace: 0,
  Client: 1,
  Project: 2,
};

const hourlyRateTargetOrder: Order.Order<HourlyRateTarget> = Order.mapInput(
  Order.Number,
  (target: HourlyRateTarget) => hourlyRateTargetPriority[target._tag]
);

const hourlyRateTargetPrecedenceOrder = Order.flip(hourlyRateTargetOrder);

const isHigherPriorityTarget = Order.isGreaterThan(hourlyRateTargetOrder);

const targetFromContext: Record<
  HourlyRateTarget["_tag"],
  (context: HourlyRateContext) => Option.Option<HourlyRateTarget>
> = {
  Workspace: () => Option.some(HourlyRateTarget.cases.Workspace.make({})),
  Client: ({ clientId }) =>
    clientId === null
      ? Option.none()
      : Option.some(HourlyRateTarget.cases.Client.make({ clientId })),
  Project: ({ projectId }) =>
    projectId === null
      ? Option.none()
      : Option.some(HourlyRateTarget.cases.Project.make({ projectId })),
};

const targetTags = EffectRecord.keys(hourlyRateTargetPriority);

function hourlyRateTargetsByPrecedence(
  context: HourlyRateContext
): ReadonlyArray<HourlyRateTarget> {
  const candidates = Array.getSomes(
    targetTags.map((tag) => targetFromContext[tag](context))
  );

  return Array.sort(candidates, hourlyRateTargetPrecedenceOrder);
}

/** Resolves the inheritance context for a single target so callers do not repeat target-to-parent rules. */
export function hourlyRateContextForTarget(
  target: HourlyRateTarget,
  {
    clientIdOfProject,
  }: {
    readonly clientIdOfProject: (projectId: ProjectId) => ClientId | null;
  }
): HourlyRateContext {
  return HourlyRateTarget.match(target, {
    Workspace: () => ({ projectId: null, clientId: null }),
    Client: ({ clientId }) => ({ projectId: null, clientId }),
    Project: ({ projectId }) => ({
      projectId,
      clientId: clientIdOfProject(projectId),
    }),
  });
}

function entriesForTarget(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget
): ReadonlyArray<HourlyRate> {
  return hourlyRates.filter((hourlyRate) =>
    Equal.equals(hourlyRate.target, target)
  );
}

/** The rows of one target, oldest first. The row from the beginning comes first. */
export function hourlyRatesForTarget(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget
): ReadonlyArray<HourlyRate> {
  return hourlyRateSchedule.toSorted(entriesForTarget(hourlyRates, target));
}

function resolveFirst(
  targets: ReadonlyArray<HourlyRateTarget>,
  entryAt: (target: HourlyRateTarget) => Option.Option<HourlyRate>
): ResolvedHourlyRate | null {
  return Option.getOrNull(
    Array.findFirst(targets, (source) =>
      Option.flatMap(entryAt(source), ({ amount }) =>
        Option.map(Option.fromNullOr(amount), (resolvedAmount) => ({
          source,
          amount: resolvedAmount,
        }))
      )
    )
  );
}

/** Pre-indexes a context's candidate schedules once so repeated day lookups avoid rescanning all rates. */
export function makeHourlyRateResolver(
  hourlyRates: ReadonlyArray<HourlyRate>,
  context: HourlyRateContext
): (day: CalendarDate) => HourlyRateAmount | null {
  const schedules = hourlyRateTargetsByPrecedence(context).map((source) => ({
    source,
    entries: hourlyRatesForTarget(hourlyRates, source),
  }));

  return (day) =>
    Option.getOrNull(
      Array.findFirst(schedules, ({ entries }) =>
        Option.flatMap(
          hourlyRateSchedule.atSorted(entries, day),
          ({ amount }) => Option.fromNullOr(amount)
        )
      )
    );
}

/** Resolves the active rate and the target it came from on a single day, stopping at the first match. */
export function resolveEffectiveHourlyRateAt(
  hourlyRates: ReadonlyArray<HourlyRate>,
  context: HourlyRateContext,
  day: CalendarDate
): ResolvedHourlyRate | null {
  return resolveFirst(hourlyRateTargetsByPrecedence(context), (target) =>
    hourlyRateSchedule.at(entriesForTarget(hourlyRates, target), day)
  );
}

/** Resolves the rate that applies beneath the context's most specific target on that day. */
export function resolveInheritedHourlyRateAt(
  hourlyRates: ReadonlyArray<HourlyRate>,
  context: HourlyRateContext,
  day: CalendarDate
): ResolvedHourlyRate | null {
  const inheritedTargets = Array.drop(
    hourlyRateTargetsByPrecedence(context),
    1
  );

  return resolveFirst(inheritedTargets, (target) =>
    hourlyRateSchedule.at(entriesForTarget(hourlyRates, target), day)
  );
}

/** The active Hourly Rate amount on that day for a context. */
export function effectiveHourlyRateAt(
  hourlyRates: ReadonlyArray<HourlyRate>,
  context: HourlyRateContext,
  day: CalendarDate
): HourlyRateAmount | null {
  return (
    resolveEffectiveHourlyRateAt(hourlyRates, context, day)?.amount ?? null
  );
}

/** The first change to this target after that day. */
export function nextHourlyRateChange(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget,
  afterDay: CalendarDate
): HourlyRate | null {
  return Option.getOrNull(
    hourlyRateSchedule.nextAfter(
      entriesForTarget(hourlyRates, target),
      afterDay
    )
  );
}

function hasHourlyRateOverrideFrom(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget,
  fromDay: CalendarDate | null
): boolean {
  return hourlyRateSchedule.hasFrom(
    entriesForTarget(hourlyRates, target),
    fromDay,
    ({ amount }) => amount !== null
  );
}

/** Higher-priority targets within scope that have their own rate on or after `fromDay`. */
export function overridingHourlyRateTargetsFrom(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget,
  fromDay: CalendarDate | null,
  isWithinScope: (candidate: HourlyRateTarget) => boolean
): ReadonlyArray<HourlyRateTarget> {
  return Array.dedupeWith(
    hourlyRates.map((hourlyRate) => hourlyRate.target),
    Equal.equals
  ).filter(
    (candidate) =>
      isHigherPriorityTarget(candidate, target) &&
      isWithinScope(candidate) &&
      hasHourlyRateOverrideFrom(hourlyRates, candidate, fromDay)
  );
}

/** Classifies entries of one target's schedule as upcoming, current, or past relative to `atDay`. */
export function makeHourlyRateStatusClassifier(
  entries: ReadonlyArray<HourlyRate>,
  atDay: CalendarDate
): (entry: HourlyRate) => EffectiveEntryStatus {
  return hourlyRateSchedule.statusesAt(entries, atDay);
}

/** What time is worth at an Hourly Rate, rounded per Time Entry so the lines of a bill add up to its total. */
export function amountAtHourlyRate(
  duration: Duration.Duration,
  hourlyRate: HourlyRateAmount,
  currency: CurrencyCode
): BigDecimal.BigDecimal {
  return roundToCurrency(
    BigDecimal.divideUnsafe(
      BigDecimal.multiply(
        hourlyRate,
        BigDecimal.fromNumberUnsafe(Duration.toMillis(duration))
      ),
      BigDecimal.fromBigInt(3_600_000n)
    ),
    currency
  );
}

export function durationAtHourlyRate(
  amount: BigDecimal.BigDecimal,
  hourlyRate: HourlyRateAmount
): Duration.Duration | null {
  if (BigDecimal.isZero(hourlyRate)) {
    return null;
  }

  return Duration.hours(
    BigDecimal.toNumberUnsafe(amount) / BigDecimal.toNumberUnsafe(hourlyRate)
  );
}
