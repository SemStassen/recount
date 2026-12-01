import { describe, expect, it } from "@effect/vitest";
import { ClientId, generateUuid, ProjectId } from "@recount/kernel";
import { BigDecimal, Duration, Schema } from "effect";

import { CurrencyCode } from "#billing/currency.ts";
import {
  amountAtHourlyRate,
  effectiveHourlyRate,
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
} from "#billing/hourly-rate.ts";

const clientId = ClientId.make(generateUuid());
const projectId = ProjectId.make(generateUuid());

const rate = (target: HourlyRateTarget, amount: string) =>
  HourlyRate.make({
    target,
    amount: Schema.decodeSync(HourlyRateAmountFromString)(amount),
  });

const workspaceHourlyRate = rate(
  HourlyRateTarget.cases.Workspace.make({}),
  "100"
);

const clientHourlyRate = rate(
  HourlyRateTarget.cases.Client.make({ clientId }),
  "80"
);

const projectHourlyRate = rate(
  HourlyRateTarget.cases.Project.make({ projectId }),
  "120"
);

describe("effective hourly rate", () => {
  it.each([
    [
      "the Project's own rate",
      [workspaceHourlyRate, clientHourlyRate, projectHourlyRate],
      "120",
    ],
    ["its Client's rate", [workspaceHourlyRate, clientHourlyRate], "80"],
    ["the Workspace rate", [workspaceHourlyRate], "100"],
  ])("is %s when that is the most specific", (_, hourlyRates, expected) => {
    const effective = effectiveHourlyRate(hourlyRates, {
      projectId,
      clientId,
    });

    expect(effective === null ? null : BigDecimal.format(effective)).toBe(
      expected
    );
  });

  it("is null when no rate applies", () => {
    expect(
      effectiveHourlyRate([clientHourlyRate, projectHourlyRate], {
        projectId: null,
        clientId: null,
      })
    ).toBeNull();
  });
});

describe("amount at hourly rate", () => {
  it.each([
    ["EUR", "rounds halves away from zero", "0.01", 30, "0.01"],
    ["EUR", "rounds to cents", "100.00", 7, "11.67"],
    ["JPY", "rounds to whole yen", "100.50", 60, "101"],
    ["BHD", "keeps three decimals", "1.00", 20, "0.333"],
  ])("in %s %s", (currency, _, hourlyRate, minutes, expected) => {
    const amount = amountAtHourlyRate(
      Duration.minutes(minutes),
      Schema.decodeSync(HourlyRateAmountFromString)(hourlyRate),
      CurrencyCode.make(currency)
    );

    expect(BigDecimal.format(amount)).toBe(expected);
  });
});
