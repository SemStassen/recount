import type { ProjectId } from "@recount/kernel";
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
 * A Project's Spend goes to that Project. A Workspace Member's Spend is split by their Project time
 * that starts in its period.
 */
export function allocateSpends(
  spends: ReadonlyArray<Spend>,
  timeEntries: ReadonlyArray<
    Pick<
      TimeEntry,
      "workspaceMemberId" | "projectId" | "startedAt" | "stoppedAt"
    >
  >,
  currency: CurrencyCode
): ReadonlyArray<SpendAllocation> {
  const timeEntriesByMember = Array.groupBy(
    timeEntries,
    ({ workspaceMemberId }) => workspaceMemberId
  );

  return spends.map((spend) => ({
    spend,
    shares: SpendTarget.match(spend.target, {
      Project: ({ projectId }) => [{ projectId, amount: spend.amount }],
      WorkspaceMember: ({ workspaceMemberId }) => {
        const periodTime = (
          timeEntriesByMember[workspaceMemberId] ?? []
        ).flatMap(({ projectId, startedAt, stoppedAt }) => {
          const startsInPeriod =
            !DateTime.isLessThan(startedAt, spend.period.start) &&
            DateTime.isLessThan(startedAt, spend.period.end);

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
