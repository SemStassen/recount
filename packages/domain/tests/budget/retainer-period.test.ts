import { describe, expect, it } from "@effect/vitest";
import { generateUuid, ProjectId, WorkspaceMemberId } from "@recount/kernel";
import * as CalendarDate from "@recount/kernel/calendar-date";
import * as CalendarMonth from "@recount/kernel/calendar-month";
import { BigDecimal, DateTime, Duration } from "effect";

import { CurrencyCode, HourlyRateTarget } from "#billing";
import { makeProjectBurns, ProjectBudgetBurn, burnTotalsSpent } from "#budget";
import type { ProjectBurn, RetainerPeriod } from "#budget";
import { SpendTarget } from "#spend";

import { makeHourlyRateFixture } from "../../fixtures/hourly-rate.ts";
import { makeProjectBudgetFixture } from "../../fixtures/project-budget.ts";
import { makeSpendFixture } from "../../fixtures/spend.ts";
import { makeTimeEntryFixture } from "../../fixtures/time-entry.ts";

const retainerProject = ProjectId.make(generateUuid());
const otherProject = ProjectId.make(generateUuid());

const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

const timeEntry = (
  projectId: ProjectId,
  startedAt: string,
  duration: Duration.Duration
) => {
  const start = DateTime.makeUnsafe(startedAt);

  return makeTimeEntryFixture({
    workspaceMemberId,
    projectId,
    interval: { start, end: DateTime.addDuration(start, duration) },
  });
};

const retainerFrom = (startMonth: string) =>
  makeProjectBudgetFixture({
    amount: "4000",
    startMonth: CalendarMonth.make(startMonth),
  });

const days = (firstDay: string, lastDay: string) => ({
  firstDay: CalendarDate.make(firstDay),
  lastDay: CalendarDate.make(lastDay),
});

const sources: Omit<Parameters<typeof makeProjectBurns>[0], "now"> = {
  currency: CurrencyCode.make("EUR"),
  hourlyRates: [
    makeHourlyRateFixture({
      target: HourlyRateTarget.cases.Project.make({
        projectId: retainerProject,
      }),
      amount: "100",
    }),
  ],
  projects: [
    { id: retainerProject, clientId: null },
    { id: otherProject, clientId: null },
  ],
  projectBudgets: new Map([[retainerProject, retainerFrom("2026-11")]]),
  spends: [],
  timeEntries: [],
  timeZone: DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam"),
};

const { format } = BigDecimal;

const summarize = (retainerPeriod: RetainerPeriod) => ({
  month: retainerPeriod.month,
  trackedHours: Duration.toHours(retainerPeriod.total.time.duration),
  time: format(retainerPeriod.total.time.atHourlyRate),
  exactSpend: format(retainerPeriod.total.spend.exact),
  estimatedSpend: format(retainerPeriod.total.spend.estimated),
  spent: format(burnTotalsSpent(retainerPeriod.total)),
});

const activeRetainerFor = (projectBurns: ReadonlyArray<ProjectBurn>) => {
  const budget = projectBurns.find(
    (projectBurn) => projectBurn.projectId === retainerProject
  )?.budget;

  return budget != null && ProjectBudgetBurn.isAnyOf(["ActiveRetainer"])(budget)
    ? budget
    : undefined;
};

describe("retainer periods", () => {
  it("counts time in the month it starts in the Workspace Time Zone, with currentPeriod and finishedPeriods newest first", () => {
    const projectBurns = makeProjectBurns({
      ...sources,
      timeEntries: [
        // 23:30 UTC on October 31 is 00:30 on November 1 in Amsterdam.
        timeEntry(retainerProject, "2026-10-31T23:30:00Z", Duration.hours(2)),
        // Starts at 23:00 on November 30 in Amsterdam and ends in December.
        timeEntry(retainerProject, "2026-11-30T22:00:00Z", Duration.hours(3)),
        // 23:30 UTC on January 31 is February 1 in Amsterdam, after this month.
        timeEntry(retainerProject, "2027-01-31T23:30:00Z", Duration.hours(8)),
        timeEntry(otherProject, "2026-11-16T09:00:00Z", Duration.hours(5)),
      ],
      // 23:30 UTC on December 31 is January 1 in Amsterdam.
      now: DateTime.makeUnsafe("2026-12-31T23:30:00Z"),
    });

    const retainer = activeRetainerFor(projectBurns);

    expect(
      retainer && {
        amount: format(retainer.amount),
        startMonth: retainer.startMonth,
        currentPeriod: summarize(retainer.currentPeriod),
        finishedPeriods: retainer.finishedPeriods.map(summarize),
      }
    ).toStrictEqual({
      amount: "4000",
      startMonth: "2026-11",
      currentPeriod: {
        month: "2027-01",
        trackedHours: 0,
        time: "0",
        exactSpend: "0",
        estimatedSpend: "0",
        spent: "0",
      },
      finishedPeriods: [
        {
          month: "2026-12",
          trackedHours: 0,
          time: "0",
          exactSpend: "0",
          estimatedSpend: "0",
          spent: "0",
        },
        {
          month: "2026-11",
          trackedHours: 5,
          time: "500",
          exactSpend: "0",
          estimatedSpend: "0",
          spent: "500",
        },
      ],
    });
  });

  it("rounds each Time Entry alone, as a Project Burn does", () => {
    const retainer = activeRetainerFor(
      makeProjectBurns({
        ...sources,
        timeEntries: [
          timeEntry(
            retainerProject,
            "2026-11-16T09:00:00Z",
            Duration.minutes(7)
          ),
          timeEntry(
            retainerProject,
            "2026-11-17T09:00:00Z",
            Duration.minutes(7)
          ),
          timeEntry(
            retainerProject,
            "2026-11-18T09:00:00Z",
            Duration.minutes(7)
          ),
        ],
        now: DateTime.makeUnsafe("2026-11-20T12:00:00Z"),
      })
    );

    expect(
      retainer && format(retainer.currentPeriod.total.time.atHourlyRate)
    ).toBe("35.01");
  });

  it("splits Spend Shares over the months by days, and the parts add up to the share", () => {
    const retainer = activeRetainerFor(
      makeProjectBurns({
        ...sources,
        spends: [
          makeSpendFixture({
            target: SpendTarget.cases.Project.make({
              projectId: retainerProject,
            }),
            period: days("2026-11-01", "2027-01-31"),
            amount: "100",
          }),
          makeSpendFixture({
            target: SpendTarget.cases.WorkspaceMember.make({
              workspaceMemberId,
            }),
            period: days("2026-10-22", "2026-11-30"),
            amount: "80",
          }),
        ],
        timeEntries: [
          timeEntry(retainerProject, "2026-11-16T09:00:00Z", Duration.hours(3)),
          timeEntry(otherProject, "2026-11-17T09:00:00Z", Duration.hours(1)),
        ],
        now: DateTime.makeUnsafe("2027-01-15T12:00:00Z"),
      })
    );

    expect(
      retainer && [
        ...retainer.finishedPeriods.toReversed().map(summarize),
        summarize(retainer.currentPeriod),
      ]
    ).toStrictEqual([
      {
        month: "2026-11",
        trackedHours: 3,
        time: "300",
        exactSpend: "32.6",
        estimatedSpend: "45",
        spent: "377.6",
      },
      {
        month: "2026-12",
        trackedHours: 0,
        time: "0",
        exactSpend: "33.7",
        estimatedSpend: "0",
        spent: "33.7",
      },
      {
        month: "2027-01",
        trackedHours: 0,
        time: "0",
        exactSpend: "33.7",
        estimatedSpend: "0",
        spent: "33.7",
      },
    ]);
  });

  it("prices each Time Entry at the Hourly Rate of its day, so a rate change mid-month applies from that day", () => {
    const retainer = activeRetainerFor(
      makeProjectBurns({
        ...sources,
        hourlyRates: [
          makeHourlyRateFixture({
            target: HourlyRateTarget.cases.Project.make({
              projectId: retainerProject,
            }),
            amount: "100",
          }),
          makeHourlyRateFixture({
            target: HourlyRateTarget.cases.Project.make({
              projectId: retainerProject,
            }),
            amount: "150",
            effectiveFrom: CalendarDate.make("2026-11-15"),
          }),
        ],
        timeEntries: [
          timeEntry(retainerProject, "2026-11-10T09:00:00Z", Duration.hours(2)),
          timeEntry(retainerProject, "2026-11-20T09:00:00Z", Duration.hours(2)),
        ],
        now: DateTime.makeUnsafe("2026-11-25T12:00:00Z"),
      })
    );

    expect(retainer && summarize(retainer.currentPeriod)).toStrictEqual({
      month: "2026-11",
      trackedHours: 4,
      time: "500",
      exactSpend: "0",
      estimatedSpend: "0",
      spent: "500",
    });
  });

  it("marks a Retainer starting after this month as UpcomingRetainer, and a one-total budget as Fixed", () => {
    const projectBurns = makeProjectBurns({
      ...sources,
      projectBudgets: new Map([
        [retainerProject, retainerFrom("2026-12")],
        [otherProject, makeProjectBudgetFixture({ amount: "4000" })],
      ]),
      timeEntries: [
        timeEntry(retainerProject, "2026-11-16T09:00:00Z", Duration.hours(3)),
        timeEntry(otherProject, "2026-11-16T09:00:00Z", Duration.hours(3)),
      ],
      now: DateTime.makeUnsafe("2026-11-20T12:00:00Z"),
    });

    expect(
      projectBurns.map((projectBurn) => ({
        projectId: projectBurn.projectId,
        kind: projectBurn.budget?._tag ?? null,
      }))
    ).toStrictEqual([
      { projectId: retainerProject, kind: "UpcomingRetainer" },
      { projectId: otherProject, kind: "Fixed" },
    ]);
  });
});
