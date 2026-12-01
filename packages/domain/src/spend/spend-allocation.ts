import { ProjectId, timeRangeContains } from "@recount/kernel";
import type { CalendarDate, TimeRange } from "@recount/kernel";
import type { Option } from "effect";
import {
  Array,
  BigDecimal,
  DateTime,
  Duration,
  Number,
  Order,
  Record,
  Schema,
} from "effect";

import { currencyMinorUnits } from "#billing";
import type { CurrencyCode } from "#billing";
import type { TimeEntry } from "#time-entry";

import { Spend, SpendTarget } from "./spend.ts";
import type { SpendAmount } from "./spend.ts";

/** Midnight in the zone, `daysLater` calendar days after the given day. */
function midnight(
  day: CalendarDate,
  timeZone: DateTime.TimeZone,
  daysLater: number
): DateTime.Utc {
  const parts = DateTime.toPartsUtc(
    DateTime.add(DateTime.makeUnsafe(`${day}T00:00:00Z`), { days: daysLater })
  );

  return DateTime.toUtc(
    DateTime.makeZonedUnsafe(
      { year: parts.year, month: parts.month, day: parts.day },
      { timeZone, adjustForTimeZone: true }
    )
  );
}

const SpendShare = Schema.Struct({
  projectId: ProjectId,
  amount: Schema.BigDecimal,
});

export type SpendShare = typeof SpendShare.Type;

/**
 * Each share is the running total rounded down to the currency, minus the running total before it,
 * so the shares add up to the Spend and each is within one minor unit of its exact part. Projects
 * go in id order, so a spare unit stays on the same Project between reads.
 */
function splitByTime(
  amount: SpendAmount,
  projectTime: ReadonlyArray<{
    readonly projectId: ProjectId;
    readonly millis: number;
  }>,
  currency: CurrencyCode
): ReadonlyArray<SpendShare> {
  const projectMillis = Array.sortWith(
    projectTime.filter(({ millis }) => millis > 0),
    ({ projectId }) => projectId,
    Order.String
  );

  const totalMillis = Number.sumAll(projectMillis.map(({ millis }) => millis));

  if (totalMillis === 0) {
    return [];
  }

  const [, shares] = Array.mapAccum(
    projectMillis,
    { millis: 0, allocated: BigDecimal.fromBigInt(0n) },
    (soFar, { projectId, millis }) => {
      const millisSoFar = soFar.millis + millis;

      // The last share takes the rest exactly, also when the amount is finer than the currency.
      const allocated =
        millisSoFar === totalMillis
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

      return [
        { millis: millisSoFar, allocated },
        {
          projectId,
          amount: BigDecimal.subtract(allocated, soFar.allocated),
        },
      ];
    }
  );

  return shares.filter((share) => !BigDecimal.isZero(share.amount));
}

export const SpendAllocation = Schema.Struct({
  spend: Spend,
  /** Empty for a Workspace Member's Spend in a period without Project time: it is Unassigned. */
  shares: Schema.Array(SpendShare),
}).annotate({ identifier: "SpendAllocation" });

export type SpendAllocation = typeof SpendAllocation.Type;

/**
 * A Project's Spend goes to that Project. A Workspace Member's Spend is split by their Project time
 * that starts in its days, from midnight of the first day to midnight after the last.
 */
export function allocateSpends({
  spends,
  timeEntries,
  currency,
  timeZone,
}: {
  readonly spends: ReadonlyArray<Spend>;
  readonly timeEntries: ReadonlyArray<
    Pick<TimeEntry, "workspaceMemberId" | "projectId" | "interval">
  >;
  readonly currency: CurrencyCode;
  /** The Workspace time zone, in which a Spend's days start and end. */
  readonly timeZone: DateTime.TimeZone;
}): ReadonlyArray<SpendAllocation> {
  const timeEntriesByWorkspaceMember = Array.groupBy(
    timeEntries,
    ({ workspaceMemberId }) => workspaceMemberId
  );

  return spends.map((spend) => ({
    spend,
    shares: SpendTarget.match(spend.target, {
      Project: ({ projectId }) => [{ projectId, amount: spend.amount }],
      WorkspaceMember: ({ workspaceMemberId }) => {
        const periodRange: TimeRange = {
          start: midnight(spend.period.firstDay, timeZone, 0),
          end: midnight(spend.period.lastDay, timeZone, 1),
        };

        const periodTime = (
          timeEntriesByWorkspaceMember[workspaceMemberId] ?? []
        ).flatMap(({ projectId, interval }) => {
          if (
            projectId === null ||
            !timeRangeContains(periodRange, interval.start)
          ) {
            return [];
          }

          return [
            {
              projectId,
              millis: Duration.toMillis(
                DateTime.distance(interval.start, interval.end)
              ),
            },
          ];
        });

        return splitByTime(
          spend.amount,
          Record.values(
            Array.groupBy(periodTime, ({ projectId }) => projectId)
          ).map((projectTime) => ({
            projectId: Array.headNonEmpty(projectTime).projectId,
            millis: Number.sumAll(projectTime.map(({ millis }) => millis)),
          })),
          currency
        );
      },
    }),
  }));
}

export function findSpendShare(
  { shares }: SpendAllocation,
  projectId: ProjectId
): Option.Option<SpendShare> {
  return Array.findFirst(shares, (share) => share.projectId === projectId);
}

export function isUnassignedSpend({ shares }: SpendAllocation): boolean {
  return shares.length === 0;
}
