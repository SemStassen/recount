import type { CalendarDate, ProjectId } from "@recount/kernel";
import type { Option } from "effect";
import {
  Array,
  BigDecimal,
  DateTime,
  Duration,
  Number,
  Order,
  Record,
} from "effect";

import { currencyMinorUnits } from "#billing";
import type { CurrencyCode } from "#billing";
import type { TimeEntry } from "#time-entry";

import { SpendTarget } from "./spend.ts";
import type { Spend, SpendAmount } from "./spend.ts";

export interface SpendShare {
  readonly projectId: ProjectId;
  readonly amount: BigDecimal.BigDecimal;
}

export interface SpendAllocation {
  readonly spend: Spend;
  /** Empty for a Workspace Member's Spend in a period without Project time: it is Unassigned. */
  readonly shares: ReadonlyArray<SpendShare>;
}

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
    Pick<
      TimeEntry,
      "workspaceMemberId" | "projectId" | "startedAt" | "stoppedAt"
    >
  >;
  readonly currency: CurrencyCode;
  /** The Workspace time zone, in which a Spend's days start and end. */
  readonly timeZone: DateTime.TimeZone;
}): ReadonlyArray<SpendAllocation> {
  const timeEntriesByMember = Array.groupBy(
    timeEntries,
    ({ workspaceMemberId }) => workspaceMemberId
  );

  return spends.map((spend) => ({
    spend,
    shares: SpendTarget.match(spend.target, {
      Project: ({ projectId }) => [{ projectId, amount: spend.amount }],
      WorkspaceMember: ({ workspaceMemberId }) => {
        const periodStart = midnight(spend.period.firstDay, timeZone, 0);
        const periodEnd = midnight(spend.period.lastDay, timeZone, 1);

        const periodTime = (
          timeEntriesByMember[workspaceMemberId] ?? []
        ).flatMap(({ projectId, startedAt, stoppedAt }) => {
          const startsInPeriod =
            !DateTime.isLessThan(startedAt, periodStart) &&
            DateTime.isLessThan(startedAt, periodEnd);

          if (projectId === null || !startsInPeriod) {
            return [];
          }

          return [
            {
              projectId,
              millis: Duration.toMillis(
                DateTime.distance(startedAt, stoppedAt)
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
