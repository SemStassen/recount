import { Activity } from "@recount/domain/activity";
import {
  CurrencyCode,
  HourlyRate,
  HourlyRateAmount,
  HourlyRateTarget,
} from "@recount/domain/billing";
import { Client } from "@recount/domain/client";
import { Project } from "@recount/domain/project";
import {
  ActivityId,
  ClientId,
  generateUuid,
  HexColor,
  ProjectId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { BigDecimal, Duration, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { makeReportCatalog } from "./report-catalog.ts";
import { groupTotals } from "./report-groups.ts";
import type { ReportGroup } from "./report-groups.ts";

const rate = (target: HourlyRateTarget, amount: string) =>
  HourlyRate.make({
    target,
    amount: Schema.decodeSync(HourlyRateAmount)(
      BigDecimal.fromStringUnsafe(amount)
    ),
  });

const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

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
  workspaceMemberId,
  projects: [billableProject],
  clients: [client],
  activities: [design, development],
});

const totals = [
  {
    projectId: billableProject.id,
    activityId: design.id,
    duration: Duration.minutes(60),
    timeEntryCount: 2,
  },
  {
    projectId: billableProject.id,
    activityId: development.id,
    duration: Duration.minutes(120),
    timeEntryCount: 1,
  },
  {
    projectId: null,
    activityId: null,
    duration: Duration.minutes(60),
    timeEntryCount: 1,
  },
];

const outline = (groups: ReadonlyArray<ReportGroup>): Array<unknown> =>
  groups.map((group) => ({
    name: group.name,
    minutes: Duration.toMinutes(group.duration),
    billableMinutes: Duration.toMinutes(group.billableDuration),
    share: group.share,
    subGroups: outline(group.subGroups),
  }));

const ratedProject = (name: string, isBillable = true) => ({
  ...Project.make({
    id: ProjectId.make(generateUuid()),
    clientId: null,
    name: Project.fields.name.make(name),
    isBillable,
    color: HexColor.make("#ff8800"),
    summary: "",
  }),
  externalProject: null,
});

describe("report groups", () => {
  it("nests Projects and Activities under Clients, largest first, with shares on top-level rows only", () => {
    const report = groupTotals(totals, "client", catalog);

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
      const { groups } = groupTotals(totals, grouping, catalog);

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
    const memberRateProject = ratedProject("Member rate");
    const ownRateProject = ratedProject("Own rate");
    const notBillableProject = ratedProject("Not billable", false);
    const projects = [memberRateProject, ownRateProject, notBillableProject];

    const ratedBilling = {
      ...billing,
      hourlyRates: [
        ...billing.hourlyRates,
        rate(
          HourlyRateTarget.cases.WorkspaceMember.make({ workspaceMemberId }),
          "80"
        ),
        rate(
          HourlyRateTarget.cases.Project.make({ projectId: ownRateProject.id }),
          "120.50"
        ),
      ],
    };

    const reportFor = (memberId: WorkspaceMemberId) =>
      groupTotals(
        projects.map((rated) => ({
          projectId: rated.id,
          activityId: null,
          duration: Duration.minutes(90),
          timeEntryCount: 1,
        })),
        "project",
        makeReportCatalog({
          billing: ratedBilling,
          workspaceMemberId: memberId,
          projects,
          clients: [],
          activities: [],
        })
      );

    const amounts = (report: ReturnType<typeof reportFor>) =>
      report.groups.map((group) => [
        group.name,
        BigDecimal.format(group.billableAmount),
      ]);

    const report = reportFor(workspaceMemberId);

    expect(amounts(report)).toStrictEqual([
      ["Member rate", "120"],
      ["Own rate", "180.75"],
      ["Not billable", "0"],
    ]);
    expect(BigDecimal.format(report.billableAmount)).toBe("300.75");

    expect(
      amounts(reportFor(WorkspaceMemberId.make(generateUuid())))
    ).toStrictEqual([
      ["Member rate", "150"],
      ["Own rate", "180.75"],
      ["Not billable", "0"],
    ]);
  });
});
