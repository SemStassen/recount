import { CurrencyCode, HourlyRateTarget } from "@recount/domain/billing";
import { makeActivityFixture } from "@recount/domain/fixtures/activity";
import { makeClientFixture } from "@recount/domain/fixtures/client";
import { makeHourlyRateFixture } from "@recount/domain/fixtures/hourly-rate";
import { makeTimeEntryFixture } from "@recount/domain/fixtures/time-entry";
import { Project } from "@recount/domain/project";
import type { TimeEntry } from "@recount/domain/time-entry";
import { generateUuid, HexColor, ProjectId } from "@recount/kernel";
import * as CalendarDate from "@recount/kernel/calendar-date";
import { BigDecimal, DateTime, Duration, Option } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { makeReportCatalog } from "../../src/features/reports/report-catalog.ts";
import { groupTimeEntries } from "../../src/features/reports/report-groups.ts";
import type { ReportGroup } from "../../src/features/reports/report-groups.ts";

const client = makeClientFixture({ name: "Acme" });

const billableProject = {
  ...Project.make({
    id: ProjectId.make(generateUuid()),
    clientId: client.id,
    name: Project.fields.name.make("Website"),
    isBillable: true,
    color: HexColor.make("#ff8800"),
    summary: "",
  }),
  externalProject: null,
};

const billing = {
  settings: { currency: CurrencyCode.make("EUR") },
  hourlyRates: [
    makeHourlyRateFixture({
      target: HourlyRateTarget.cases.Project.make({
        projectId: billableProject.id,
      }),
      amount: "100",
    }),
  ],
};

const design = makeActivityFixture({ name: "Design" });

const development = makeActivityFixture({ name: "Development" });

const utcZone = DateTime.zoneMakeNamedUnsafe("UTC");

const catalog = makeReportCatalog({
  billing: Option.some(billing),
  projects: [billableProject],
  clients: [client],
  activities: [design, development],
  workspaceTimeZone: utcZone,
});

const entry = (
  minutes: number,
  assignment: Pick<TimeEntry, "projectId" | "activityId">
) => {
  const startedAt = DateTime.makeUnsafe("2026-10-12T09:00:00Z");

  return makeTimeEntryFixture({
    interval: {
      start: startedAt,
      end: DateTime.add(startedAt, { minutes }),
    },
    ...assignment,
  });
};

const timeEntries = [
  entry(30, { projectId: billableProject.id, activityId: design.id }),
  entry(30, { projectId: billableProject.id, activityId: design.id }),
  entry(120, { projectId: billableProject.id, activityId: development.id }),
  entry(60, { projectId: null, activityId: null }),
];

const outline = (groups: ReadonlyArray<ReportGroup>): Array<unknown> =>
  groups.map((group) => ({
    name: group.name,
    minutes: Duration.toMinutes(group.duration),
    billableMinutes: Duration.toMinutes(group.billableDuration),
    share: group.share,
    subGroups: outline(group.subGroups),
  }));

const ratedProject = (
  name: string,
  {
    clientId = null,
    isBillable = true,
  }: Partial<Pick<Project, "clientId" | "isBillable">> = {}
) => ({
  ...Project.make({
    id: ProjectId.make(generateUuid()),
    clientId,
    name: Project.fields.name.make(name),
    isBillable,
    color: HexColor.make("#ff8800"),
    summary: "",
  }),
  externalProject: null,
});

describe("report groups", () => {
  it("nests Projects and Activities under Clients, largest first, with shares on top-level rows only", () => {
    const report = groupTimeEntries(timeEntries, "client", catalog);

    expect(Duration.toMinutes(report.duration)).toBe(240);
    expect(Duration.toMinutes(report.billableDuration)).toBe(180);
    expect(report.timeEntryCount).toBe(4);
    expect(outline(report.groups)).toStrictEqual([
      {
        name: "Acme",
        minutes: 180,
        billableMinutes: 180,
        share: 0.75,
        subGroups: [
          {
            name: "Website",
            minutes: 180,
            billableMinutes: 180,
            share: null,
            subGroups: [
              {
                name: "Development",
                minutes: 120,
                billableMinutes: 120,
                share: null,
                subGroups: [],
              },
              {
                name: "Design",
                minutes: 60,
                billableMinutes: 60,
                share: null,
                subGroups: [],
              },
            ],
          },
        ],
      },
      {
        name: "No client",
        minutes: 60,
        billableMinutes: 0,
        share: 0.25,
        subGroups: [],
      },
    ]);
  });

  it.each(["project", "activity"] as const)(
    "starts from the %s and gives every row a distinct id",
    (grouping) => {
      const { groups } = groupTimeEntries(timeEntries, grouping, catalog);

      const ids = groups.flatMap((group) => [
        group.id,
        ...group.subGroups.map((subGroup) => subGroup.id),
      ]);

      expect(new Set(ids).size).toBe(ids.length);
      expect(groups.map((group) => group.subGroups.length)).toStrictEqual(
        grouping === "project" ? [2, 0] : [1, 1, 0]
      );
    }
  );

  it("prices a Project at its Client's rate and time that is not billable at zero", () => {
    const clientRateProject = ratedProject("Client rate", {
      clientId: client.id,
    });

    const notBillableProject = ratedProject("Not billable", {
      isBillable: false,
    });

    const projects = [clientRateProject, notBillableProject];

    const report = groupTimeEntries(
      projects.map((rated) =>
        entry(90, { projectId: rated.id, activityId: null })
      ),
      "project",
      makeReportCatalog({
        billing: Option.some({
          ...billing,
          hourlyRates: [
            ...billing.hourlyRates,
            makeHourlyRateFixture({
              target: HourlyRateTarget.cases.Client.make({
                clientId: client.id,
              }),
              amount: "80",
            }),
          ],
        }),
        projects,
        clients: [client],
        activities: [],
        workspaceTimeZone: utcZone,
      })
    );

    expect(
      report.groups.map((group) => [
        group.name,
        BigDecimal.format(group.billableAmount),
      ])
    ).toStrictEqual([
      ["Client rate", "120"],
      ["Not billable", "0"],
    ]);
  });

  it("adds up each entry's amount rounded to the currency, like the CSV", () => {
    const report = groupTimeEntries(
      [7, 7, 7].map((minutes) =>
        entry(minutes, { projectId: billableProject.id, activityId: null })
      ),
      "project",
      catalog
    );

    // 7 minutes at 100 per hour is 11.666…, which rounds to 11.67 per entry.
    expect(BigDecimal.format(report.billableAmount)).toBe("35.01");
  });

  it("bills entries on the same Project before and after a rate change at their respective rates", () => {
    const projectTarget = HourlyRateTarget.cases.Project.make({
      projectId: billableProject.id,
    });

    const historicalCatalog = makeReportCatalog({
      billing: Option.some({
        settings: { currency: CurrencyCode.make("EUR") },
        hourlyRates: [
          makeHourlyRateFixture({
            target: projectTarget,
            effectiveFrom: null,
            amount: "100",
          }),
          makeHourlyRateFixture({
            target: projectTarget,
            effectiveFrom: CalendarDate.make("2026-10-15"),
            amount: "150",
          }),
        ],
      }),
      projects: [billableProject],
      clients: [client],
      activities: [],
      workspaceTimeZone: utcZone,
    });

    const beforeChangeStart = DateTime.makeUnsafe("2026-10-14T09:00:00Z");
    const afterChangeStart = DateTime.makeUnsafe("2026-10-15T09:00:00Z");

    const entries = [
      makeTimeEntryFixture({
        interval: {
          start: beforeChangeStart,
          end: DateTime.add(beforeChangeStart, { hours: 2 }),
        },
        projectId: billableProject.id,
        activityId: null,
      }),
      makeTimeEntryFixture({
        interval: {
          start: afterChangeStart,
          end: DateTime.add(afterChangeStart, { hours: 2 }),
        },
        projectId: billableProject.id,
        activityId: null,
      }),
    ];

    const report = groupTimeEntries(entries, "project", historicalCatalog);

    // 2h * 100 + 2h * 150 = 200 + 300 = 500
    expect(BigDecimal.format(report.billableAmount)).toBe("500");
  });
});
