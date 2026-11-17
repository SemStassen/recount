import { ClientId, ProjectId } from "@recount/kernel";
import { BigDecimal, Duration, Schema } from "effect";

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

export const HourlyRateTarget = Schema.Union([
  Schema.TaggedStruct("Workspace", {}),
  Schema.TaggedStruct("Client", { clientId: ClientId }),
  Schema.TaggedStruct("Project", { projectId: ProjectId }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type HourlyRateTarget = typeof HourlyRateTarget.Type;

export const HourlyRate = Schema.Struct({
  target: HourlyRateTarget,
  amount: HourlyRateAmount,
});

export type HourlyRate = typeof HourlyRate.Type;

function hourlyRateTargetKey(target: HourlyRateTarget): string {
  return HourlyRateTarget.match(target, {
    Workspace: () => "Workspace",
    Client: ({ clientId }) => `Client:${clientId}`,
    Project: ({ projectId }) => `Project:${projectId}`,
  });
}

// Tables and burns look up a rate for every row, so each list of rates is indexed once.
const hourlyRateByTargetKeyByList = new WeakMap<
  ReadonlyArray<HourlyRate>,
  ReadonlyMap<string, HourlyRateAmount>
>();

/** The rate set on this target itself, not one it inherits. */
export function ownHourlyRate(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget
): HourlyRateAmount | null {
  let hourlyRateByTargetKey = hourlyRateByTargetKeyByList.get(hourlyRates);

  if (hourlyRateByTargetKey === undefined) {
    hourlyRateByTargetKey = new Map(
      hourlyRates.map(({ target: rateTarget, amount }) => [
        hourlyRateTargetKey(rateTarget),
        amount,
      ])
    );
    hourlyRateByTargetKeyByList.set(hourlyRates, hourlyRateByTargetKey);
  }

  return hourlyRateByTargetKey.get(hourlyRateTargetKey(target)) ?? null;
}

/** The most specific rate applies: Project, then Client, then Workspace. */
export function effectiveHourlyRate(
  hourlyRates: ReadonlyArray<HourlyRate>,
  {
    projectId,
    clientId,
  }: {
    readonly projectId: ProjectId | null;
    readonly clientId: ClientId | null;
  }
): HourlyRateAmount | null {
  if (projectId !== null) {
    const projectHourlyRate = ownHourlyRate(
      hourlyRates,
      HourlyRateTarget.cases.Project.make({ projectId })
    );

    if (projectHourlyRate !== null) {
      return projectHourlyRate;
    }
  }

  if (clientId !== null) {
    const clientHourlyRate = ownHourlyRate(
      hourlyRates,
      HourlyRateTarget.cases.Client.make({ clientId })
    );

    if (clientHourlyRate !== null) {
      return clientHourlyRate;
    }
  }

  return ownHourlyRate(hourlyRates, HourlyRateTarget.cases.Workspace.make({}));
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
