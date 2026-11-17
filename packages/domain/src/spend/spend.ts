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

export const SpendAllocation = Schema.Struct({
  shares: Schema.Array(
    Schema.Struct({
      projectId: ProjectId,
      amount: Schema.BigDecimal,
      /** True when the share follows logged time, not a Project the Spend names. */
      isEstimate: Schema.Boolean,
    })
  ),
  /** What no Project carries: a Workspace Member's Spend in a period without Project time. */
  unassigned: Schema.BigDecimal,
});

export type SpendAllocation = typeof SpendAllocation.Type;

/** A Spend with how it splits across Projects. */
export const AllocatedSpend = Schema.Struct({
  ...Spend.fields,
  allocation: SpendAllocation,
});

export type AllocatedSpend = typeof AllocatedSpend.Type;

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
  const timed = memberTime.filter(({ duration }) => !Duration.isZero(duration));

  if (!Array.isArrayNonEmpty(timed)) {
    return { shares: [], unassigned: amount };
  }

  const scale = currencyMinorUnits(currency);
  const minorUnit = BigDecimal.make(1n, scale);

  const totalMillis = BigDecimal.fromNumberUnsafe(
    Duration.toMillis(
      Array.reduce(timed, Duration.zero, (total, { duration }) =>
        Duration.sum(total, duration)
      )
    )
  );

  const parts = Array.map(timed, ({ projectId, duration }) => {
    const exact = BigDecimal.divideUnsafe(
      BigDecimal.multiply(
        amount,
        BigDecimal.fromNumberUnsafe(Duration.toMillis(duration))
      ),
      totalMillis
    );

    const roundedDown = BigDecimal.round(exact, { scale, mode: "floor" });

    return {
      projectId,
      amount: roundedDown,
      remainder: BigDecimal.subtract(exact, roundedDown),
    };
  });

  // Largest remainder: each share rounds down, then the minor units left go to the shares that lost
  // the most, so no share goes below its exact part by a unit or more.
  const byRemainder = Array.sort(
    parts,
    Order.combine(
      Order.flip(
        Order.mapInput(
          BigDecimal.Order,
          (part: (typeof parts)[number]) => part.remainder
        )
      ),
      // Equal remainders need a fixed order, or the extra unit moves between reads.
      Order.mapInput(Order.String, (part) => part.projectId)
    )
  );

  const extras = new Map<ProjectId, BigDecimal.BigDecimal>();

  let left = BigDecimal.subtract(
    amount,
    BigDecimal.sumAll(parts.map((part) => part.amount))
  );

  for (const part of byRemainder) {
    if (BigDecimal.isLessThan(left, minorUnit)) {
      break;
    }

    extras.set(part.projectId, minorUnit);
    left = BigDecimal.subtract(left, minorUnit);
  }

  // An amount finer than the currency, such as 100.5 JPY, leaves less than a unit.
  const [first] = byRemainder;
  extras.set(
    first.projectId,
    BigDecimal.sum(
      extras.get(first.projectId) ?? BigDecimal.fromBigInt(0n),
      left
    )
  );

  return {
    shares: parts.flatMap(({ projectId, amount: roundedDown }) => {
      const share = BigDecimal.sum(
        roundedDown,
        extras.get(projectId) ?? BigDecimal.fromBigInt(0n)
      );

      return BigDecimal.isZero(share)
        ? []
        : [{ projectId, amount: share, isEstimate: true }];
    }),
    unassigned: BigDecimal.fromBigInt(0n),
  };
}

/** What a Spend puts on one Project: zero when it puts nothing there. */
export function projectShare(
  allocation: SpendAllocation,
  projectId: ProjectId
): BigDecimal.BigDecimal {
  return BigDecimal.sumAll(
    allocation.shares
      .filter((share) => share.projectId === projectId)
      .map((share) => share.amount)
  );
}
