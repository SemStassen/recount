import { describe, expect, it } from "@effect/vitest";
import { generateUuid, ProjectId, WorkspaceMemberId } from "@recount/kernel";
import * as CalendarDate from "@recount/kernel/calendar-date";
import { BigDecimal, DateTime, Duration } from "effect";

import { CurrencyCode, HourlyRateTarget } from "#billing";
import {
  isProjectBudgetOverspent,
  makeProjectBurns,
  ProjectBudgetBurn,
  burnTotalsSpent,
} from "#budget";
import { SpendTarget } from "#spend";

import { makeHourlyRateFixture } from "../../fixtures/hourly-rate.ts";
import { makeProjectBudgetFixture } from "../../fixtures/project-budget.ts";
import { makeSpendFixture } from "../../fixtures/spend.ts";
import { makeTimeEntryFixture } from "../../fixtures/time-entry.ts";

const ratedProject = ProjectId.make(generateUuid());
const unratedProject = ProjectId.make(generateUuid());

const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

const startedAt = DateTime.makeUnsafe("2026-11-16T09:00:00Z");

const timeEntry = (projectId: ProjectId, duration: Duration.Duration) =>
  makeTimeEntryFixture({
    workspaceMemberId,
    projectId,
    interval: {
      start: startedAt,
      end: DateTime.addDuration(startedAt, duration),
    },
  });

const euro = CurrencyCode.make("EUR");

const timeEntries = [
  timeEntry(ratedProject, Duration.hours(5)),
  timeEntry(ratedProject, Duration.hours(5)),
  timeEntry(unratedProject, Duration.hours(4)),
];

const projectBurns = makeProjectBurns({
  currency: euro,
  hourlyRates: [
    makeHourlyRateFixture({
      target: HourlyRateTarget.cases.Project.make({ projectId: ratedProject }),
      amount: "100",
    }),
  ],
  projects: [
    { id: ratedProject, clientId: null },
    { id: unratedProject, clientId: null },
  ],
  projectBudgets: new Map([
    [ratedProject, makeProjectBudgetFixture({ amount: "1300" })],
  ]),
  spends: [
    makeSpendFixture({
      target: SpendTarget.cases.Project.make({ projectId: ratedProject }),
      amount: "200",
    }),
    // Split 10 : 4 by the Workspace Member's time on the two Projects.
    makeSpendFixture({
      target: SpendTarget.cases.WorkspaceMember.make({ workspaceMemberId }),
      amount: "140",
    }),
  ],
  timeEntries,
  timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
  now: startedAt,
});

const { format } = BigDecimal;

const projectBurnFor = (projectId: ProjectId) =>
  projectBurns.find((projectBurn) => projectBurn.projectId === projectId);

describe(makeProjectBurns, () => {
  it("burns a budget with time at the Hourly Rate plus Spend, and spending all of it is not overspent", () => {
    const projectBurn = projectBurnFor(ratedProject);

    expect(
      projectBurn?.budget &&
        ProjectBudgetBurn.isAnyOf(["Fixed"])(projectBurn.budget) && {
          time: format(projectBurn.total.time.atHourlyRate),
          exactSpend: format(projectBurn.total.spend.exact),
          estimatedSpend: format(projectBurn.total.spend.estimated),
          spent: format(burnTotalsSpent(projectBurn.total)),
          isOverspent: isProjectBudgetOverspent({
            budget: projectBurn.budget.amount,
            spent: burnTotalsSpent(projectBurn.total),
          }),
        }
    ).toStrictEqual({
      time: "1000",
      exactSpend: "200",
      estimatedSpend: "100",
      spent: "1300",
      isOverspent: false,
    });
  });

  it("rounds each Time Entry alone, so what it spent equals a report's amount", () => {
    const [projectBurn] = makeProjectBurns({
      currency: CurrencyCode.make("EUR"),
      hourlyRates: [
        makeHourlyRateFixture({
          target: HourlyRateTarget.cases.Project.make({
            projectId: ratedProject,
          }),
          amount: "100",
        }),
      ],
      projects: [{ id: ratedProject, clientId: null }],
      projectBudgets: new Map(),
      spends: [],
      timeEntries: [
        timeEntry(ratedProject, Duration.minutes(7)),
        timeEntry(ratedProject, Duration.minutes(7)),
        timeEntry(ratedProject, Duration.minutes(7)),
      ],
      timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
      now: startedAt,
    });

    // 7 minutes at 100 per hour is 11.666…, which rounds to 11.67 per entry.
    expect(projectBurn && format(projectBurn.total.time.atHourlyRate)).toBe(
      "35.01"
    );
  });

  it("gives a Project without a rate or budget zero time burn", () => {
    const projectBurn = projectBurnFor(unratedProject);

    expect(
      projectBurn?.budget === null && {
        trackedHours: Duration.toHours(projectBurn.total.time.duration),
        time: format(projectBurn.total.time.atHourlyRate),
        estimatedSpend: format(projectBurn.total.spend.estimated),
        spent: format(burnTotalsSpent(projectBurn.total)),
      }
    ).toStrictEqual({
      trackedHours: 4,
      time: "0",
      estimatedSpend: "40",
      spent: "40",
    });
  });
});

describe("Hourly Rate changes during a Project", () => {
  it("prices each Time Entry at the Hourly Rate of the day it started in the Workspace Time Zone", () => {
    const entryAt = (start: string, duration: Duration.Duration) =>
      makeTimeEntryFixture({
        workspaceMemberId,
        projectId: ratedProject,
        interval: {
          start: DateTime.makeUnsafe(start),
          end: DateTime.addDuration(DateTime.makeUnsafe(start), duration),
        },
      });

    const [projectBurn] = makeProjectBurns({
      currency: euro,
      hourlyRates: [
        makeHourlyRateFixture({
          target: HourlyRateTarget.cases.Project.make({
            projectId: ratedProject,
          }),
          amount: "100",
        }),
        makeHourlyRateFixture({
          target: HourlyRateTarget.cases.Project.make({
            projectId: ratedProject,
          }),
          amount: "150",
          effectiveFrom: CalendarDate.make("2026-11-15"),
        }),
      ],
      projects: [{ id: ratedProject, clientId: null }],
      projectBudgets: new Map(),
      spends: [],
      timeEntries: [
        entryAt("2026-11-10T09:00:00Z", Duration.hours(2)),
        // 23:30 UTC on November 14 is 00:30 on November 15 in Amsterdam.
        entryAt("2026-11-14T23:30:00Z", Duration.hours(1)),
        entryAt("2026-11-20T09:00:00Z", Duration.hours(2)),
      ],
      timeZone: DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam"),
      now: DateTime.makeUnsafe("2026-11-25T12:00:00Z"),
    });

    // 2 hours at 100, then 1 hour and 2 hours at 150.
    expect(projectBurn && format(projectBurn.total.time.atHourlyRate)).toBe(
      "650"
    );
  });
});
