import { describe, expect, it } from "@effect/vitest";
import {
  CalendarDate,
  ClientId,
  generateUuid,
  ProjectId,
} from "@recount/kernel";
import { BigDecimal, Duration, Option, Schema } from "effect";

import { CurrencyCode } from "#billing/currency.ts";
import {
  amountAtHourlyRate,
  effectiveHourlyRateAt,
  HourlyRate,
  hourlyRateContextForTarget,
  hourlyRatesForTarget,
  makeHourlyRateResolver,
  makeHourlyRateStatusClassifier,
  nextHourlyRateChange,
  overridingHourlyRateTargetsFrom,
  resolveEffectiveHourlyRateAt,
  resolveInheritedHourlyRateAt,
  HourlyRateAmountFromString,
  HourlyRateTarget,
} from "#billing/hourly-rate.ts";
import type {
  HourlyRateAmount,
  HourlyRateContext,
} from "#billing/hourly-rate.ts";

import { makeHourlyRateFixture } from "../../fixtures/hourly-rate.ts";

const clientId = ClientId.make(generateUuid());
const projectId = ProjectId.make(generateUuid());

const workspace = HourlyRateTarget.cases.Workspace.make({});
const client = HourlyRateTarget.cases.Client.make({ clientId });
const project = HourlyRateTarget.cases.Project.make({ projectId });

const on = (day: string) => CalendarDate.make(day);

const rate = (
  target: HourlyRateTarget,
  amount: string | null,
  effectiveFrom: string | null = null
): HourlyRate => {
  if (effectiveFrom === null) {
    if (amount === null) {
      throw new Error("A starting rate needs an amount");
    }

    return makeHourlyRateFixture({ target, amount });
  }

  return makeHourlyRateFixture({
    target,
    amount,
    effectiveFrom: on(effectiveFrom),
  });
};

const format = (amount: HourlyRateAmount | null) =>
  amount === null ? null : BigDecimal.format(amount);

const alwaysInScope = () => true;

const clientIdOfTestProject = (id: ProjectId) =>
  id === projectId ? clientId : null;

const projectAndClient = { projectId, clientId };

const effectiveOn = (
  hourlyRates: ReadonlyArray<HourlyRate>,
  day: string,
  ids: {
    readonly projectId: ProjectId | null;
    readonly clientId: ClientId | null;
  } = projectAndClient
) => format(effectiveHourlyRateAt(hourlyRates, ids, on(day)));

describe("effective hourly rate on a day", () => {
  const hourlyRates = [
    rate(workspace, "100"),
    rate(client, "80", "2026-03-01"),
    rate(project, "120", "2026-06-01"),
  ];

  it.each([
    ["before the Client rate starts, the Workspace rate", "2026-02-28", "100"],
    ["on the day the Client rate starts, the Client rate", "2026-03-01", "80"],
    [
      "before the Project rate starts, still the Client rate",
      "2026-05-31",
      "80",
    ],
    [
      "on the day the Project rate starts, the Project rate",
      "2026-06-01",
      "120",
    ],
    ["long after, the most recent Project rate", "2027-01-15", "120"],
  ])("is %s", (_, day, expected) => {
    expect(effectiveOn(hourlyRates, day)).toBe(expected);
  });

  it("keeps the Project's rate over a Client raise that came after it", () => {
    const withClientRaise = [
      rate(workspace, "100"),
      rate(client, "80", "2026-01-01"),
      rate(client, "90", "2026-05-01"),
      rate(project, "120", "2026-01-01"),
    ];

    expect(effectiveOn(withClientRaise, "2026-06-01")).toBe("120");
    expect(
      effectiveOn(withClientRaise, "2026-06-01", { projectId: null, clientId })
    ).toBe("90");
  });

  it("is null before the first rate starts", () => {
    expect(
      effectiveOn([rate(workspace, "100", "2026-04-01")], "2026-03-31", {
        projectId: null,
        clientId: null,
      })
    ).toBeNull();
  });

  it("is null when no rate applies", () => {
    expect(
      effectiveOn([rate(client, "80"), rate(project, "120")], "2026-01-01", {
        projectId: null,
        clientId: null,
      })
    ).toBeNull();
  });
});

describe("base rate and dated changes", () => {
  const hourlyRates = [
    rate(workspace, "100"),
    rate(workspace, "110", "2026-04-01"),
  ];

  it.each([
    ["before the change, the base rate", "2026-03-31", "100"],
    ["on the change day, the new rate", "2026-04-01", "110"],
    ["after the change, the new rate", "2026-12-31", "110"],
  ])("is %s", (_, day, expected) => {
    expect(
      effectiveOn(hourlyRates, day, { projectId: null, clientId: null })
    ).toBe(expected);
  });
});

describe("clearing a rate from a day", () => {
  it("falls back to the Client rate from that day on and keeps the earlier Project rate", () => {
    const hourlyRates = [
      rate(workspace, "100"),
      rate(client, "80"),
      rate(project, "120"),
      rate(project, null, "2026-07-01"),
    ];

    expect(effectiveOn(hourlyRates, "2026-06-30")).toBe("120");
    expect(effectiveOn(hourlyRates, "2026-07-01")).toBe("80");
    expect(effectiveOn(hourlyRates, "2026-12-31")).toBe("80");
    expect(
      resolveEffectiveHourlyRateAt(
        hourlyRates,
        projectAndClient,
        on("2026-07-01")
      )?.source
    ).toStrictEqual(client);
  });

  it("falls back to the Workspace rate when the Project has no Client", () => {
    const hourlyRates = [
      rate(workspace, "100"),
      rate(project, "120"),
      rate(project, null, "2026-07-01"),
    ];

    expect(
      effectiveOn(hourlyRates, "2026-07-01", { projectId, clientId: null })
    ).toBe("100");
  });

  it("clears the Workspace default from a day, so no rate applies from then on", () => {
    const hourlyRates = [
      rate(workspace, "100"),
      rate(workspace, null, "2026-09-01"),
    ];

    expect(
      effectiveOn(hourlyRates, "2026-08-31", {
        projectId: null,
        clientId: null,
      })
    ).toBe("100");
    expect(
      effectiveOn(hourlyRates, "2026-09-01", {
        projectId: null,
        clientId: null,
      })
    ).toBeNull();
  });
});

describe("hourly rates for a target", () => {
  it("orders the base rate first, then the dated rates ascending, and keeps only that target", () => {
    const hourlyRates = [
      rate(client, "70", "2026-05-01"),
      rate(workspace, "100", "2026-05-01"),
      rate(client, "60", "2026-02-01"),
      rate(client, "50"),
      rate(workspace, "90"),
    ];

    expect(
      hourlyRatesForTarget(hourlyRates, client).map(
        ({ effectiveFrom, amount }) => ({
          effectiveFrom,
          amount: format(amount),
        })
      )
    ).toStrictEqual([
      { effectiveFrom: null, amount: "50" },
      { effectiveFrom: "2026-02-01", amount: "60" },
      { effectiveFrom: "2026-05-01", amount: "70" },
    ]);
  });
});

describe("next hourly rate change", () => {
  const hourlyRates = [
    rate(workspace, "100"),
    rate(workspace, "110", "2026-04-01"),
    rate(workspace, null, "2026-09-01"),
    rate(client, "70", "2026-06-01"),
  ];

  it.each([
    [
      "the first change after a day before it",
      "2026-03-01",
      "2026-04-01",
      "110",
    ],
    [
      "the next one after a day that is already a change",
      "2026-04-01",
      "2026-09-01",
      null,
    ],
    ["the change after a day in the middle", "2026-05-15", "2026-09-01", null],
  ])("is %s", (_, afterDay, changeDay, amount) => {
    const change = nextHourlyRateChange(hourlyRates, workspace, on(afterDay));

    expect(change?.effectiveFrom ?? null).toBe(changeDay);
    expect(format(change?.amount ?? null)).toBe(amount);
  });

  it("ignores the base rate, which is not a change", () => {
    expect(
      nextHourlyRateChange(
        [rate(workspace, "100")],
        workspace,
        on("2020-01-01")
      )
    ).toBeNull();
  });

  it("is null after the last change, and only looks at its own target", () => {
    expect(
      nextHourlyRateChange(hourlyRates, workspace, on("2026-09-01"))
    ).toBeNull();
    expect(
      nextHourlyRateChange(hourlyRates, client, on("2026-01-01"))?.effectiveFrom
    ).toBe("2026-06-01");
  });
});

describe("overriding hourly rate targets from a day", () => {
  it("returns no overrides when no higher-priority target has a rate", () => {
    expect(
      overridingHourlyRateTargetsFrom(
        [rate(workspace, "100")],
        workspace,
        on("2026-01-01"),
        alwaysInScope
      )
    ).toStrictEqual([]);
    expect(
      overridingHourlyRateTargetsFrom(
        [rate(workspace, "100"), rate(client, "80"), rate(project, "120")],
        project,
        null,
        alwaysInScope
      )
    ).toStrictEqual([]);
  });

  it("finds higher-priority targets active on or after the day and respects scope", () => {
    const hourlyRates = [
      rate(workspace, "100"),
      rate(client, "80"),
      rate(project, "120", "2026-03-01"),
      rate(project, null, "2026-07-01"),
    ];

    expect(
      overridingHourlyRateTargetsFrom(
        hourlyRates,
        workspace,
        on("2026-02-01"),
        alwaysInScope
      )
    ).toStrictEqual([client, project]);

    expect(
      overridingHourlyRateTargetsFrom(
        hourlyRates,
        client,
        on("2026-07-01"),
        alwaysInScope
      )
    ).toStrictEqual([]);

    expect(
      overridingHourlyRateTargetsFrom(
        hourlyRates,
        workspace,
        on("2026-06-30"),
        HourlyRateTarget.isAnyOf(["Project"])
      )
    ).toStrictEqual([project]);
  });

  it("ignores targets whose only row clears a rate", () => {
    expect(
      overridingHourlyRateTargetsFrom(
        [rate(project, null, "2026-07-01")],
        workspace,
        null,
        alwaysInScope
      )
    ).toStrictEqual([]);
  });
});

describe("hourly rate status classifier", () => {
  it("classifies a target's schedule entries relative to a day", () => {
    const base = rate(project, "100");
    const active = rate(project, "120", "2026-03-01");
    const upcoming = rate(project, "140", "2026-09-01");
    const entries = [base, active, upcoming];
    const statusOf = makeHourlyRateStatusClassifier(entries, on("2026-06-01"));

    expect(statusOf(base)).toBe("past");
    expect(statusOf(active)).toBe("current");
    expect(statusOf(upcoming)).toBe("upcoming");
  });
});

describe("hourly rate schema invariant", () => {
  it("rejects a base rate with neither effectiveFrom nor amount", () => {
    expect(
      Option.isNone(
        Schema.decodeUnknownOption(HourlyRate)({
          target: workspace,
          effectiveFrom: null,
          amount: null,
        })
      )
    ).toBe(true);
  });
});

describe("hourly rate resolver", () => {
  it("resolves multiple dates consistently with effectiveHourlyRateAt", () => {
    const hourlyRates = [
      rate(workspace, "100"),
      rate(client, "80", "2026-02-01"),
      rate(project, "120", "2026-03-01"),
      rate(project, null, "2026-05-01"),
    ];

    const resolve = makeHourlyRateResolver(hourlyRates, projectAndClient);

    expect(format(resolve(on("2026-01-15")))).toBe("100");
    expect(format(resolve(on("2026-02-15")))).toBe("80");
    expect(format(resolve(on("2026-04-01")))).toBe("120");
    expect(format(resolve(on("2026-05-01")))).toBe("80");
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

describe("hourly rate context for target", () => {
  it("builds the inheritance context for each target kind", () => {
    expect(
      hourlyRateContextForTarget(workspace, {
        clientIdOfProject: clientIdOfTestProject,
      })
    ).toStrictEqual({ projectId: null, clientId: null });
    expect(
      hourlyRateContextForTarget(client, {
        clientIdOfProject: clientIdOfTestProject,
      })
    ).toStrictEqual({ projectId: null, clientId });
    expect(
      hourlyRateContextForTarget(project, {
        clientIdOfProject: clientIdOfTestProject,
      })
    ).toStrictEqual({ projectId, clientId });
  });
});

describe("resolve effective hourly rate", () => {
  const hourlyRates = [
    rate(workspace, "100"),
    rate(client, "80", "2026-03-01"),
    rate(project, "120", "2026-06-01"),
    rate(project, null, "2026-07-01"),
  ];

  const resolved = (
    day: string,
    context: HourlyRateContext = projectAndClient
  ) => {
    const result = resolveEffectiveHourlyRateAt(hourlyRates, context, on(day));

    return result === null
      ? null
      : { source: result.source._tag, amount: format(result.amount) };
  };

  it.each([
    [
      "before the Client rate, the Workspace",
      "2026-02-28",
      { source: "Workspace", amount: "100" },
    ],
    [
      "once the Client rate starts, the Client",
      "2026-03-01",
      { source: "Client", amount: "80" },
    ],
    [
      "once the Project rate starts, the Project",
      "2026-06-01",
      { source: "Project", amount: "120" },
    ],
    [
      "after the Project rate is cleared, the Client",
      "2026-07-01",
      { source: "Client", amount: "80" },
    ],
  ])("is %s", (_, day, expected) => {
    expect(resolved(day)).toStrictEqual(expected);
  });

  it("falls back to the Workspace when a cleared Project has no Client", () => {
    expect(resolved("2026-07-01", { projectId, clientId: null })).toStrictEqual(
      {
        source: "Workspace",
        amount: "100",
      }
    );
  });

  it("is null when no target has a rate", () => {
    expect(
      resolveEffectiveHourlyRateAt([], projectAndClient, on("2026-01-01"))
    ).toBeNull();
  });
});

describe("resolve inherited hourly rate", () => {
  const hourlyRates = [
    rate(workspace, "100"),
    rate(client, "80", "2026-03-01"),
    rate(project, "120"),
  ];

  const inherited = (context: HourlyRateContext, day: string) => {
    const result = resolveInheritedHourlyRateAt(hourlyRates, context, on(day));

    return result === null
      ? null
      : { source: result.source._tag, amount: format(result.amount) };
  };

  it("gives a Project the Client rate, ignoring its own rate", () => {
    expect(inherited(projectAndClient, "2026-06-01")).toStrictEqual({
      source: "Client",
      amount: "80",
    });
  });

  it("gives a Project the Workspace rate before the Client rate starts", () => {
    expect(inherited(projectAndClient, "2026-02-28")).toStrictEqual({
      source: "Workspace",
      amount: "100",
    });
  });

  it("gives a Project the Workspace rate when it has no Client", () => {
    expect(
      inherited({ projectId, clientId: null }, "2026-06-01")
    ).toStrictEqual({ source: "Workspace", amount: "100" });
  });

  it("gives a Client the Workspace rate", () => {
    expect(
      inherited({ projectId: null, clientId }, "2026-06-01")
    ).toStrictEqual({
      source: "Workspace",
      amount: "100",
    });
  });

  it("gives the Workspace nothing to inherit", () => {
    expect(
      inherited({ projectId: null, clientId: null }, "2026-06-01")
    ).toBeNull();
  });
});
