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

import { MoneyAmount, roundToCurrency } from "#billing";
import type { CurrencyCode } from "#billing";

/** A Workspace Member's Spend is split across the Projects of their time in its period. */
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

export interface ProjectTime {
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

const zero = BigDecimal.fromBigInt(0n);

/**
 * A Project's Spend goes to that Project. A Workspace Member's Spend is split by their Project time
 * in its period. Shares are rounded to the currency, and the largest share takes the rounding
 * difference, so the shares add up to the Spend.
 */
export function allocateSpend(
  { target, amount }: Pick<Spend, "target" | "amount">,
  memberTime: ReadonlyArray<ProjectTime>,
  currency: CurrencyCode
): SpendAllocation {
  return SpendTarget.match(target, {
    Project: ({ projectId }) => ({
      shares: [{ projectId, amount, isEstimate: false }],
      unassigned: zero,
    }),
    WorkspaceMember: () => splitByTime(amount, memberTime, currency),
  });
}

function splitByTime(
  amount: MoneyAmount,
  memberTime: ReadonlyArray<ProjectTime>,
  currency: CurrencyCode
): SpendAllocation {
  const timed = memberTime.filter(({ duration }) => !Duration.isZero(duration));

  if (!Array.isArrayNonEmpty(timed)) {
    return { shares: [], unassigned: amount };
  }

  const totalMillis = BigDecimal.fromNumberUnsafe(
    Duration.toMillis(
      Array.reduce(timed, Duration.zero, (total, { duration }) =>
        Duration.sum(total, duration)
      )
    )
  );

  const shares = timed.map(({ projectId, duration }) => ({
    projectId,
    amount: roundToCurrency(
      BigDecimal.divideUnsafe(
        BigDecimal.multiply(
          amount,
          BigDecimal.fromNumberUnsafe(Duration.toMillis(duration))
        ),
        totalMillis
      ),
      currency
    ),
    isEstimate: true,
  }));

  const largest = Array.max(
    timed,
    Order.mapInput(Duration.Order, ({ duration }: ProjectTime) => duration)
  );

  const difference = BigDecimal.subtract(
    amount,
    BigDecimal.sumAll(shares.map((share) => share.amount))
  );

  return {
    shares: shares.map((share) =>
      share.projectId === largest.projectId
        ? { ...share, amount: BigDecimal.sum(share.amount, difference) }
        : share
    ),
    unassigned: zero,
  };
}
