import { describe, expect, it } from "@effect/vitest";
import {
  CalendarDate,
  generateUuid,
  ProjectId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { BigDecimal, DateTime, Duration, Option } from "effect";

import { CurrencyCode, HourlyRateTarget } from "#billing";
import {
  finishedRetainerPeriods,
  makeBudget,
  ProjectBudgetRenewal,
  projectBurnSpent,
  RetainerFirstDay,
  retainerPeriodOn,
} from "#budget";
import type { RetainerPeriod } from "#budget";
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

const retainerFrom = (retainerFirstDay: string) =>
  makeProjectBudgetFixture({
    projectId: retainerProject,
    amount: "4000",
    renewal: ProjectBudgetRenewal.cases.Monthly.make({
      retainerFirstDay: RetainerFirstDay.make(retainerFirstDay),
    }),
  });

const days = (firstDay: string, lastDay: string) => ({
  firstDay: CalendarDate.make(firstDay),
  lastDay: CalendarDate.make(lastDay),
});

const sources: Omit<Parameters<typeof makeBudget>[0], "now"> = {
  currency: CurrencyCode.make("EUR"),
  hourlyRates: [
    makeHourlyRateFixture({
      target: HourlyRateTarget.cases.Workspace.make({}),
      amount: "100",
    }),
  ],
  projects: [
    { id: retainerProject, clientId: null },
    { id: otherProject, clientId: null },
  ],
  projectBudgets: [retainerFrom("2026-11-01")],
  spends: [],
  timeEntries: [],
  timeZone: DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam"),
};

const { format } = BigDecimal;

const summarize = (retainerPeriods: ReadonlyArray<RetainerPeriod>) =>
  retainerPeriods.map((retainerPeriod) => ({
    firstDay: retainerPeriod.firstDay,
    lastDay: retainerPeriod.lastDay,
    trackedHours: Duration.toHours(retainerPeriod.time.duration),
    time: format(retainerPeriod.time.atHourlyRate),
    exactSpend: format(retainerPeriod.spend.exact),
    estimatedSpend: format(retainerPeriod.spend.estimated),
    spent: format(projectBurnSpent(retainerPeriod)),
  }));

describe("retainer periods", () => {
  it("counts time in the month it starts in the Workspace Time Zone, from the first month to this month", () => {
    const { retainerPeriods } = makeBudget({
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

    expect(
      retainerPeriods.map((retainerPeriod) => ({
        projectId: retainerPeriod.projectId,
        amount: format(retainerPeriod.amount),
        firstDay: retainerPeriod.firstDay,
        lastDay: retainerPeriod.lastDay,
        trackedHours: Duration.toHours(retainerPeriod.time.duration),
        time: format(retainerPeriod.time.atHourlyRate),
      }))
    ).toStrictEqual([
      {
        projectId: retainerProject,
        amount: "4000",
        firstDay: "2026-11-01",
        lastDay: "2026-11-30",
        trackedHours: 5,
        time: "500",
      },
      {
        projectId: retainerProject,
        amount: "4000",
        firstDay: "2026-12-01",
        lastDay: "2026-12-31",
        trackedHours: 0,
        time: "0",
      },
      {
        projectId: retainerProject,
        amount: "4000",
        firstDay: "2027-01-01",
        lastDay: "2027-01-31",
        trackedHours: 0,
        time: "0",
      },
    ]);
  });

  it("rounds each Time Entry alone, as a Project Burn does", () => {
    const {
      retainerPeriods: [retainerPeriod],
    } = makeBudget({
      ...sources,
      timeEntries: [
        timeEntry(retainerProject, "2026-11-16T09:00:00Z", Duration.minutes(7)),
        timeEntry(retainerProject, "2026-11-17T09:00:00Z", Duration.minutes(7)),
        timeEntry(retainerProject, "2026-11-18T09:00:00Z", Duration.minutes(7)),
      ],
      now: DateTime.makeUnsafe("2026-11-20T12:00:00Z"),
    });

    expect(retainerPeriod && format(retainerPeriod.time.atHourlyRate)).toBe(
      "35.01"
    );
  });

  it("splits Spend Shares over the months by days, and the parts add up to the share", () => {
    const { retainerPeriods } = makeBudget({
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
          target: SpendTarget.cases.WorkspaceMember.make({ workspaceMemberId }),
          period: days("2026-10-22", "2026-11-30"),
          amount: "80",
        }),
      ],
      timeEntries: [
        timeEntry(retainerProject, "2026-11-16T09:00:00Z", Duration.hours(3)),
        timeEntry(otherProject, "2026-11-17T09:00:00Z", Duration.hours(1)),
      ],
      now: DateTime.makeUnsafe("2027-01-15T12:00:00Z"),
    });

    expect(summarize(retainerPeriods)).toStrictEqual([
      {
        ...days("2026-11-01", "2026-11-30"),
        trackedHours: 3,
        time: "300",
        exactSpend: "32.6",
        estimatedSpend: "45",
        spent: "377.6",
      },
      {
        ...days("2026-12-01", "2026-12-31"),
        trackedHours: 0,
        time: "0",
        exactSpend: "33.7",
        estimatedSpend: "0",
        spent: "33.7",
      },
      {
        ...days("2027-01-01", "2027-01-31"),
        trackedHours: 0,
        time: "0",
        exactSpend: "33.7",
        estimatedSpend: "0",
        spent: "33.7",
      },
    ]);
  });

  it("gives no Retainer Period to a Retainer that starts after this month, or to a budget of one total", () => {
    const { retainerPeriods } = makeBudget({
      ...sources,
      projectBudgets: [
        retainerFrom("2026-12-01"),
        makeProjectBudgetFixture({ projectId: otherProject, amount: "4000" }),
      ],
      timeEntries: [
        timeEntry(retainerProject, "2026-11-16T09:00:00Z", Duration.hours(3)),
        timeEntry(otherProject, "2026-11-16T09:00:00Z", Duration.hours(3)),
      ],
      now: DateTime.makeUnsafe("2026-11-20T12:00:00Z"),
    });

    expect(retainerPeriods).toStrictEqual([]);
  });

  it("finds the period containing a day and lists finished periods newest first", () => {
    const { retainerPeriods } = makeBudget({
      ...sources,
      now: DateTime.makeUnsafe("2027-01-15T12:00:00Z"),
    });

    const day = CalendarDate.make("2027-01-15");

    expect(
      Option.map(
        retainerPeriodOn(retainerPeriods, day),
        ({ firstDay }) => firstDay
      )
    ).toStrictEqual(Option.some("2027-01-01"));

    expect(
      finishedRetainerPeriods(retainerPeriods, day).map(
        ({ firstDay }) => firstDay
      )
    ).toStrictEqual(["2026-12-01", "2026-11-01"]);

    expect(
      retainerPeriodOn(retainerPeriods, CalendarDate.make("2026-10-31"))
    ).toStrictEqual(Option.none());
  });
});
