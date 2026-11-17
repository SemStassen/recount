import { ProjectId, SpendId, WorkspaceMemberId } from "@recount/kernel";
import {
  Array,
  BigDecimal,
  DateTime,
  Duration,
  Effect,
  Order,
  Schema,
} from "effect";

import { currencyMinorUnits, MoneyAmount } from "#billing";
import type { CurrencyCode } from "#billing";
import type { TimeEntry } from "#time-entry";

export const SpendTarget = Schema.Union([
  Schema.TaggedStruct("Project", { projectId: ProjectId }),
  Schema.TaggedStruct("WorkspaceMember", {
    workspaceMemberId: WorkspaceMemberId,
  }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type SpendTarget = typeof SpendTarget.Type;

/** The instants [start, end) that the Spend paid for. */
export const SpendPeriod = Schema.Struct({
  start: Schema.DateTimeUtc,
  end: Schema.DateTimeUtc,
}).check(
  Schema.makeFilter(({ start, end }) =>
    DateTime.isLessThan(start, end)
      ? true
      : { path: ["end"], issue: "End the period after it starts" }
  )
);

export type SpendPeriod = typeof SpendPeriod.Type;

export const SpendVendor = Schema.Trim.check(Schema.isMinLength(1)).pipe(
  Schema.brand("SpendVendor")
);

export type SpendVendor = typeof SpendVendor.Type;

export const Spend = Schema.Struct({
  id: SpendId,
  target: SpendTarget,
  period: SpendPeriod,
  amount: MoneyAmount,
  vendor: SpendVendor,
  note: Schema.Trim.pipe(Schema.withConstructorDefault(Effect.succeed(""))),
});

export type Spend = typeof Spend.Type;

export const SpendPatch = Schema.Struct({
  target: Schema.optionalKey(SpendTarget),
  period: Schema.optionalKey(SpendPeriod),
  amount: Schema.optionalKey(MoneyAmount),
  vendor: Schema.optionalKey(SpendVendor),
  note: Schema.optionalKey(Schema.Trim),
});

export type SpendPatch = typeof SpendPatch.Type;

/** A Time Entry on a Project, which can split the Spend of its Workspace Member. */
export type ProjectTimeEntry = Pick<
  TimeEntry,
  "workspaceMemberId" | "startedAt" | "stoppedAt"
> & { readonly projectId: ProjectId };

interface ProjectTime {
  readonly projectId: ProjectId;
  readonly duration: Duration.Duration;
}

interface SpendShare {
  readonly projectId: ProjectId;
  readonly amount: BigDecimal.BigDecimal;
  /** True when the share follows logged time, not a Project the Spend names. */
  readonly isEstimate: boolean;
}

export interface SpendAllocation {
  readonly shares: ReadonlyArray<SpendShare>;
  /** What no Project carries: a Workspace Member's Spend in a period without Project time. */
  readonly unassigned: BigDecimal.BigDecimal;
}

/**
 * A Project's Spend goes to that Project. A Workspace Member's Spend is split by their Project time
 * that starts in its period, rounded to the currency so the shares add up to the Spend.
 */
export function allocateSpend(
  { target, period, amount }: Pick<Spend, "target" | "period" | "amount">,
  timeEntries: ReadonlyArray<ProjectTimeEntry>,
  currency: CurrencyCode
): SpendAllocation {
  return SpendTarget.match(target, {
    Project: ({ projectId }) => ({
      shares: [{ projectId, amount, isEstimate: false }],
      unassigned: BigDecimal.fromBigInt(0n),
    }),
    WorkspaceMember: ({ workspaceMemberId }) => {
      const memberTimeEntries = timeEntries.filter(
        (timeEntry) =>
          timeEntry.workspaceMemberId === workspaceMemberId &&
          !DateTime.isLessThan(timeEntry.startedAt, period.start) &&
          DateTime.isLessThan(timeEntry.startedAt, period.end)
      );

      return splitByTime(
        amount,
        Object.values(
          Array.groupBy(memberTimeEntries, ({ projectId }) => projectId)
        ).map((projectTimeEntries) => ({
          projectId: projectTimeEntries[0].projectId,
          duration: Array.reduce(
            projectTimeEntries,
            Duration.zero,
            (total, { startedAt, stoppedAt }) =>
              Duration.sum(total, DateTime.distance(startedAt, stoppedAt))
          ),
        })),
        currency
      );
    },
  });
}

function splitByTime(
  amount: MoneyAmount,
  memberTime: ReadonlyArray<ProjectTime>,
  currency: CurrencyCode
): SpendAllocation {
  const totalMillis = Array.reduce(
    memberTime,
    0,
    (total, { duration }) => total + Duration.toMillis(duration)
  );

  if (totalMillis === 0) {
    return { shares: [], unassigned: amount };
  }

  // Each share is the running total rounded down, minus the running total before it, so the shares
  // add up to the Spend and each is within one minor unit of its exact part. A fixed order keeps a
  // spare unit on the same Project between reads.
  const byProjectId = Array.sort(
    memberTime,
    Order.mapInput(Order.String, ({ projectId }: ProjectTime) => projectId)
  );

  let millisSoFar = 0;
  let allocatedSoFar = BigDecimal.fromBigInt(0n);

  const shares = byProjectId.flatMap(({ projectId, duration }, index) => {
    millisSoFar += Duration.toMillis(duration);

    // The last share takes the rest exactly, also when the amount is finer than the currency.
    const allocated =
      index === byProjectId.length - 1
        ? amount
        : BigDecimal.round(
            BigDecimal.divideUnsafe(
              BigDecimal.multiply(
                amount,
                BigDecimal.fromNumberUnsafe(millisSoFar)
              ),
              BigDecimal.fromNumberUnsafe(totalMillis)
            ),
            { scale: currencyMinorUnits(currency), mode: "floor" }
          );

    const share = BigDecimal.subtract(allocated, allocatedSoFar);
    allocatedSoFar = allocated;

    return BigDecimal.isZero(share)
      ? []
      : [{ projectId, amount: share, isEstimate: true }];
  });

  return { shares, unassigned: BigDecimal.fromBigInt(0n) };
}
