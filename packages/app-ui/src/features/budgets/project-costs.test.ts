import {
  CostRate,
  CostRateTarget,
  CurrencyCode,
  HourlyRateAmountFromString,
  MoneyAmountFromString,
  ProjectBudget,
  ProjectBudgetAmountFromString,
} from "@recount/domain/billing";
import { Spend, SpendTarget } from "@recount/domain/spend";
import {
  generateUuid,
  ProjectId,
  SpendId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { BigDecimal, DateTime, Duration, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { makeProjectCosts } from "./project-costs.ts";

const website = ProjectId.make(generateUuid());
const app = ProjectId.make(generateUuid());
const costed = WorkspaceMemberId.make(generateUuid());
const uncosted = WorkspaceMemberId.make(generateUuid());

const spend = (target: SpendTarget, amount: string) => ({
  ...Spend.make({
    id: SpendId.make(generateUuid()),
    target,
    period: {
      start: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
      end: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
    },
    amount: Schema.decodeSync(MoneyAmountFromString)(amount),
    vendor: Spend.fields.vendor.make("Anthropic"),
  }),
  memberTime: [
    { projectId: website, duration: Duration.hours(3) },
    { projectId: app, duration: Duration.hours(1) },
  ],
});

const costs = makeProjectCosts({
  billing: {
    settings: { currency: CurrencyCode.make("EUR") },
    hourlyRates: [],
    costRates: [
      CostRate.make({
        target: CostRateTarget.cases.WorkspaceMember.make({
          workspaceMemberId: costed,
        }),
        amount: Schema.decodeSync(HourlyRateAmountFromString)("50"),
      }),
    ],
    projectBudgets: [
      ProjectBudget.make({
        projectId: website,
        amount: Schema.decodeSync(ProjectBudgetAmountFromString)("1000"),
      }),
    ],
  },
  projectTime: [
    {
      projectId: website,
      workspaceMemberId: costed,
      duration: Duration.hours(10),
    },
    {
      projectId: website,
      workspaceMemberId: uncosted,
      duration: Duration.hours(2),
    },
    { projectId: app, workspaceMemberId: costed, duration: Duration.hours(4) },
  ],
  spends: [
    spend(SpendTarget.cases.Project.make({ projectId: website }), "200"),
    spend(
      SpendTarget.cases.WorkspaceMember.make({ workspaceMemberId: costed }),
      "100"
    ),
  ],
});

const { format } = BigDecimal;

describe(makeProjectCosts, () => {
  it("burns a budget with time at cost plus the Project's spend", () => {
    const cost = costs.forProject(website);

    expect({
      timeCost: format(cost.timeCost),
      uncostedHours: Duration.toHours(cost.uncostedDuration),
      spend: format(cost.spend),
      estimatedSpend: format(cost.estimatedSpend),
      spent: format(cost.spent),
      health: cost.budget?.health,
    }).toStrictEqual({
      timeCost: "500",
      uncostedHours: 2,
      spend: "275",
      estimatedSpend: "75",
      spent: "775",
      health: "onTrack",
    });
  });

  it("has no budget for a Project without one", () => {
    const cost = costs.forProject(app);

    expect([cost.budget, format(cost.spent)]).toStrictEqual([null, "225"]);
  });
});
