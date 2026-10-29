import { ProjectId, WorkspaceMemberId } from "@recount/kernel";
import { BigDecimal, Duration, Schema } from "effect";

const hourlyRateAmountChecks = [
  Schema.isGreaterThanOrEqualToBigDecimal(BigDecimal.fromBigInt(0n)),
  // PostgreSQL stores amounts as numeric(12, 2).
  Schema.isLessThanBigDecimal(BigDecimal.fromBigInt(10_000_000_000n)),
  Schema.makeFilter(
    (amount: BigDecimal.BigDecimal) => BigDecimal.normalize(amount).scale <= 2,
    { message: "Use at most two decimals" }
  ),
] as const;

/** An amount of the Workspace currency for one hour of billable work. */
export const HourlyRateAmount = Schema.BigDecimal.check(
  ...hourlyRateAmountChecks
).pipe(Schema.brand("HourlyRateAmount"));

export type HourlyRateAmount = typeof HourlyRateAmount.Type;

export const HourlyRateAmountFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(HourlyRateAmount)
);

/** What an Hourly Rate applies to. */
export const HourlyRateTarget = Schema.Union([
  Schema.TaggedStruct("Workspace", {}),
  Schema.TaggedStruct("WorkspaceMember", {
    workspaceMemberId: WorkspaceMemberId,
  }),
  Schema.TaggedStruct("Project", { projectId: ProjectId }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type HourlyRateTarget = typeof HourlyRateTarget.Type;

export const HourlyRate = Schema.Struct({
  target: HourlyRateTarget,
  amount: HourlyRateAmount,
});

export type HourlyRate = typeof HourlyRate.Type;

/** The most specific rate applies: Project, then Workspace Member, then Workspace. */
export function effectiveHourlyRate(
  hourlyRates: ReadonlyArray<HourlyRate>,
  {
    projectId,
    workspaceMemberId,
  }: {
    readonly projectId: ProjectId | null;
    readonly workspaceMemberId: WorkspaceMemberId;
  }
): HourlyRateAmount | null {
  const amountFor = (applies: (target: HourlyRateTarget) => boolean) =>
    hourlyRates.find((hourlyRate) => applies(hourlyRate.target))?.amount;

  return (
    amountFor(
      (target) =>
        HourlyRateTarget.guards.Project(target) &&
        target.projectId === projectId
    ) ??
    amountFor(
      (target) =>
        HourlyRateTarget.guards.WorkspaceMember(target) &&
        target.workspaceMemberId === workspaceMemberId
    ) ??
    amountFor(HourlyRateTarget.guards.Workspace) ??
    null
  );
}

const millisPerHour = BigDecimal.fromBigInt(3_600_000n);

export function billableAmount(
  duration: Duration.Duration,
  amount: HourlyRateAmount
): BigDecimal.BigDecimal {
  return BigDecimal.divideUnsafe(
    BigDecimal.multiply(
      amount,
      BigDecimal.fromNumberUnsafe(Duration.toMillis(duration))
    ),
    millisPerHour
  );
}
