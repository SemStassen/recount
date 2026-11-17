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

const SpendAmount = MoneyAmount.check(
  Schema.isGreaterThanBigDecimal(BigDecimal.fromBigInt(0n), {
    message: "Use an amount above 0",
  })
).pipe(Schema.brand("SpendAmount"));

type SpendAmount = typeof SpendAmount.Type;

export const SpendAmountFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(SpendAmount)
);

const SpendNotes = Schema.Trim;

const SpendVendor = Schema.Trim.check(Schema.isMinLength(1)).pipe(
  Schema.brand("SpendVendor")
);

export const Spend = Schema.Struct({
  id: SpendId,
  target: SpendTarget,
  period: Schema.Struct({
    start: Schema.DateTimeUtc,
    end: Schema.DateTimeUtc,
  }).check(
    Schema.makeFilter(({ start, end }) =>
      DateTime.isLessThan(start, end)
        ? true
        : { path: ["end"], issue: "End the period after it starts" }
    )
  ),
  amount: SpendAmount,
  vendor: SpendVendor,
  notes: SpendNotes.pipe(Schema.withConstructorDefault(Effect.succeed(""))),
});

export type Spend = typeof Spend.Type;

export const SpendPatch = Schema.Struct({
  target: Schema.optionalKey(Spend.fields.target),
  period: Schema.optionalKey(Spend.fields.period),
  amount: Schema.optionalKey(Spend.fields.amount),
  vendor: Schema.optionalKey(Spend.fields.vendor),
  // Without the create default, so a patch that leaves notes out keeps them.
  notes: Schema.optionalKey(SpendNotes),
});

interface SpendShare {
  readonly projectId: ProjectId;
  readonly amount: BigDecimal.BigDecimal;
  /** True when the share follows tracked time, not a Project the Spend names. */
  readonly isEstimate: boolean;
}

export interface SpendAllocation {
  readonly shares: ReadonlyArray<SpendShare>;
  /** What no Project carries: a Workspace Member's Spend in a period without Project time. */
  readonly unassigned: BigDecimal.BigDecimal;
}

/**
 * One allocation for each Spend, in order. A Project's Spend goes to that Project. A Workspace
 * Member's Spend is split by their Project time that starts in its period, rounded to the currency
 * so the shares add up to the Spend.
 */
export function allocateSpends(
  spends: ReadonlyArray<Spend>,
  timeEntries: ReadonlyArray<
    Pick<TimeEntry, "workspaceMemberId" | "startedAt" | "stoppedAt"> & {
      readonly projectId: ProjectId;
    }
  >,
  currency: CurrencyCode
): ReadonlyArray<SpendAllocation> {
  const timeEntriesByMember = Array.groupBy(
    timeEntries,
    ({ workspaceMemberId }) => workspaceMemberId
  );

  return spends.map(({ target, period, amount }) =>
    SpendTarget.match(target, {
      Project: ({ projectId }) => ({
        shares: [{ projectId, amount, isEstimate: false }],
        unassigned: BigDecimal.fromBigInt(0n),
      }),
      WorkspaceMember: ({ workspaceMemberId }) => {
        const periodTimeEntries = (
          timeEntriesByMember[workspaceMemberId] ?? []
        ).filter(
          ({ startedAt }) =>
            !DateTime.isLessThan(startedAt, period.start) &&
            DateTime.isLessThan(startedAt, period.end)
        );

        return splitByTime(
          amount,
          Object.values(
            Array.groupBy(periodTimeEntries, ({ projectId }) => projectId)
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
    })
  );
}

function splitByTime(
  amount: SpendAmount,
  memberTime: ReadonlyArray<{
    readonly projectId: ProjectId;
    readonly duration: Duration.Duration;
  }>,
  currency: CurrencyCode
): SpendAllocation {
  const trackedTime = memberTime.filter(
    ({ duration }) => Duration.toMillis(duration) > 0
  );

  const totalMillis = Array.reduce(
    trackedTime,
    0,
    (total, { duration }) => total + Duration.toMillis(duration)
  );

  if (totalMillis === 0) {
    return { shares: [], unassigned: amount };
  }

  // Each share is the running total rounded down, minus the running total before it, so the shares
  // add up to the Spend and each is within one minor unit of its exact part. A fixed order keeps a
  // spare unit on the same Project between reads.
  const byProjectId = Array.sortWith(
    trackedTime,
    ({ projectId }) => projectId,
    Order.String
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
