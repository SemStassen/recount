import { Activity } from "@recount/domain/activity";
import {
  CurrencyCode,
  HourlyRate,
  HourlyRateAmount,
  HourlyRateTarget,
} from "@recount/domain/billing";
import { Client } from "@recount/domain/client";
import { Project } from "@recount/domain/project";
import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import {
  ActivityId,
  ClientId,
  generateUuid,
  HexColor,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { BigDecimal, DateTime, Duration, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { makeReportCatalog } from "./report-catalog.ts";
import { groupTimeEntries } from "./report-groups.ts";
import type { ReportGroup } from "./report-groups.ts";

const rate = (target: HourlyRateTarget, amount: string) =>
  HourlyRate.make({
    target,
    amount: Schema.decodeSync(HourlyRateAmount)(
      BigDecimal.fromStringUnsafe(amount)
    ),
  });

const billing = {
  settings: { currency: CurrencyCode.make("EUR") },
  hourlyRates: [rate(HourlyRateTarget.cases.Workspace.make({}), "100")],
};

const client = Client.make({
  id: ClientId.make(generateUuid()),
  name: Client.fields.name.make("Acme"),
});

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

const design = Activity.make({
  id: ActivityId.make(generateUuid()),
  name: Activity.fields.name.make("Design"),
});

const development = Activity.make({
  id: ActivityId.make(generateUuid()),
  name: Activity.fields.name.make("Development"),
});

const catalog = makeReportCatalog({
  billing,
  projects: [billableProject],
  clients: [client],
  activities: [design, development],
});

const entry = (
  minutes: number,
  assignment: Pick<CompletedTimeEntry, "projectId" | "activityId">
) => {
  const startedAt = DateTime.makeUnsafe("2026-10-12T09:00:00Z");

  return CompletedTimeEntry.make({
    id: TimeEntryId.make(generateUuid()),
    workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
    startedAt,
    stoppedAt: DateTime.add(startedAt, { minutes }),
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

  it("prices billable time at the most specific hourly rate", () => {
    const workspaceRateProject = ratedProject("Workspace rate");

    const clientRateProject = ratedProject("Client rate", {
      clientId: client.id,
    });

    const ownRateProject = ratedProject("Own rate", { clientId: client.id });

    const notBillableProject = ratedProject("Not billable", {
      isBillable: false,
    });

    const projects = [
      workspaceRateProject,
      clientRateProject,
      ownRateProject,
      notBillableProject,
    ];

    const report = groupTimeEntries(
      projects.map((rated) =>
        entry(90, { projectId: rated.id, activityId: null })
      ),
      "project",
      makeReportCatalog({
        billing: {
          ...billing,
          hourlyRates: [
            ...billing.hourlyRates,
            rate(
              HourlyRateTarget.cases.Client.make({ clientId: client.id }),
              "80"
            ),
            rate(
              HourlyRateTarget.cases.Project.make({
                projectId: ownRateProject.id,
              }),
              "120.50"
            ),
          ],
        },
        projects,
        clients: [client],
        activities: [],
      })
    );

    expect(
      report.groups.map((group) => [
        group.name,
        BigDecimal.format(group.billableAmount),
      ])
    ).toStrictEqual([
      ["Workspace rate", "150"],
      ["Client rate", "120"],
      ["Own rate", "180.75"],
      ["Not billable", "0"],
    ]);
    expect(BigDecimal.format(report.billableAmount)).toBe("450.75");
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
});
