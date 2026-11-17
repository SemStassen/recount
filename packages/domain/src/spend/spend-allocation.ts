import type { ProjectId } from "@recount/kernel";
import { Array, BigDecimal, DateTime, Duration, Order } from "effect";

import { currencyMinorUnits } from "#billing";
import type { CurrencyCode } from "#billing";
import type { TimeEntry } from "#time-entry";

import { SpendTarget } from "./spend.ts";
import type { Spend, SpendAmount } from "./spend.ts";

export interface SpendShare {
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
 * Member's Spend is split by their Project time that starts in its period.
 */
export function allocateSpends(
  spends: ReadonlyArray<Spend>,
  timeEntries: ReadonlyArray<TimeEntry>,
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
        const millisByProject = new Map<ProjectId, number>();

        for (const timeEntry of timeEntriesByMember[workspaceMemberId] ?? []) {
          if (
            timeEntry.projectId === null ||
            DateTime.isLessThan(timeEntry.startedAt, period.start) ||
            !DateTime.isLessThan(timeEntry.startedAt, period.end)
          ) {
            continue;
          }

          millisByProject.set(
            timeEntry.projectId,
            (millisByProject.get(timeEntry.projectId) ?? 0) +
              Duration.toMillis(
                DateTime.distance(timeEntry.startedAt, timeEntry.stoppedAt)
              )
          );
        }

        return splitByTime(amount, millisByProject, currency);
      },
    })
  );
}

/**
 * Each share is the running total rounded down to the currency, minus the running total before it,
 * so the shares add up to the Spend and each is within one minor unit of its exact part. Projects
 * go in id order, so a spare unit stays on the same Project between reads.
 */
function splitByTime(
  amount: SpendAmount,
  millisByProject: ReadonlyMap<ProjectId, number>,
  currency: CurrencyCode
): SpendAllocation {
  const projectMillis = Array.sortWith(
    [...millisByProject].filter(([, millis]) => millis > 0),
    ([projectId]) => projectId,
    Order.String
  );

  const totalMillis = Array.reduce(
    projectMillis,
    0,
    (total, [, millis]) => total + millis
  );

  if (totalMillis === 0) {
    return { shares: [], unassigned: amount };
  }

  const [, shares] = Array.mapAccum(
    projectMillis,
    { millis: 0, allocated: BigDecimal.fromBigInt(0n) },
    (soFar, [projectId, millis]) => {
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
          isEstimate: true,
        },
      ];
    }
  );

  return {
    shares: shares.filter((share) => !BigDecimal.isZero(share.amount)),
    unassigned: BigDecimal.fromBigInt(0n),
  };
}
