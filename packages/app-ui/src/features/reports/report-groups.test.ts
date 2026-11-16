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
import { BigDecimal, Duration, Option, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { makeReportCatalog } from "./report-catalog.ts";
import type { ClassifiableTime } from "./report-catalog.ts";
import { groupReportTime } from "./report-groups.ts";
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
  billing: Option.some(billing),
  workspaceMembers: Option.none(),
  projects: [billableProject],
  clients: [client],
  activities: [design, development],
});

const time = (
  minutes: number,
  assignment: Pick<ClassifiableTime, "projectId" | "activityId">,
  {
    entryCount = 1,
    workspaceMemberId = null,
  }: Partial<Pick<ClassifiableTime, "entryCount" | "workspaceMemberId">> = {}
): ClassifiableTime => ({
  ...assignment,
  workspaceMemberId,
  entryDuration: Duration.minutes(minutes),
  entryCount,
});

const reportTime = [
  time(
    30,
    { projectId: billableProject.id, activityId: design.id },
    { entryCount: 2 }
  ),
  time(120, { projectId: billableProject.id, activityId: development.id }),
  time(60, { projectId: null, activityId: null }),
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
    const report = groupReportTime(reportTime, "client", catalog);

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
      const { groups } = groupReportTime(reportTime, grouping, catalog);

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

    const report = groupReportTime(
      projects.map((rated) =>
        time(90, { projectId: rated.id, activityId: null })
      ),
      "project",
      makeReportCatalog({
        billing: Option.some({
          ...billing,
          hourlyRates: [
            ...billing.hourlyRates,
            rate(
              HourlyRateTarget.cases.Client.make({ clientId: client.id }),
              "80"
            ),
          ],
        }),
        workspaceMembers: Option.none(),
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
      ["Client rate", "120"],
      ["Not billable", "0"],
    ]);
  });

  it("prices each of a row's entries rounded to the currency, like the CSV", () => {
    const report = groupReportTime(
      [
        time(
          7,
          { projectId: billableProject.id, activityId: null },
          { entryCount: 3 }
        ),
      ],
      "project",
      catalog
    );

    // 7 minutes at 100 per hour is 11.666…, which rounds to 11.67 per entry.
    expect(BigDecimal.format(report.billableAmount)).toBe("35.01");
  });

  it("nests each Workspace Member's Projects under them", () => {
    const noor = {
      id: WorkspaceMemberId.make(generateUuid()),
      username: "noor",
    };

    const sem = { id: WorkspaceMemberId.make(generateUuid()), username: "sem" };

    const { groups } = groupReportTime(
      [
        time(
          60,
          { projectId: billableProject.id, activityId: null },
          { workspaceMemberId: noor.id }
        ),
        time(
          30,
          { projectId: null, activityId: null },
          { workspaceMemberId: sem.id }
        ),
      ],
      "workspaceMember",
      makeReportCatalog({
        billing: Option.none(),
        workspaceMembers: Option.some([noor, sem]),
        projects: [billableProject],
        clients: [client],
        activities: [],
      })
    );

    expect(outline(groups)).toStrictEqual([
      {
        name: "noor",
        minutes: 60,
        billableMinutes: 60,
        share: 2 / 3,
        subGroups: [
          {
            name: "Website",
            minutes: 60,
            billableMinutes: 60,
            share: null,
            subGroups: [],
          },
        ],
      },
      {
        name: "sem",
        minutes: 30,
        billableMinutes: 0,
        share: 1 / 3,
        subGroups: [],
      },
    ]);
  });
});
