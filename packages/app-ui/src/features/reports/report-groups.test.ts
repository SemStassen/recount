import { Activity } from "@recount/domain/activity";
import { Client } from "@recount/domain/client";
import { Project } from "@recount/domain/project";
import {
  ActivityId,
  ClientId,
  generateUUID,
  HexColor,
  ProjectId,
} from "@recount/kernel";
import { Duration } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { groupTotals } from "./report-groups.ts";
import type { ReportGroup } from "./report-groups.ts";

const client = Client.make({
  id: ClientId.make(generateUUID()),
  name: Client.fields.name.make("Acme"),
});

const billableProject = {
  ...Project.make({
    id: ProjectId.make(generateUUID()),
    clientId: client.id,
    name: Project.fields.name.make("Website"),
    isBillable: true,
    color: HexColor.make("#ff8800"),
    summary: "",
  }),
  externalProject: null,
};

const design = Activity.make({
  id: ActivityId.make(generateUUID()),
  name: Activity.fields.name.make("Design"),
});

const development = Activity.make({
  id: ActivityId.make(generateUUID()),
  name: Activity.fields.name.make("Development"),
});

const catalog = {
  projects: new Map([[billableProject.id, billableProject]]),
  clients: new Map([[client.id, client]]),
  activities: new Map([
    [design.id, design],
    [development.id, development],
  ]),
};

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
});
