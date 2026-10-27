import { Activity } from "@recount/domain/activity";
import { Client } from "@recount/domain/client";
import { Project } from "@recount/domain/project";
import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import {
  ActivityId,
  ClientId,
  generateUUID,
  HexColor,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { DateTime } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { makeReportCatalog } from "./report-catalog.ts";
import { formatTimeEntriesCsv } from "./time-entries-csv.ts";

const client = Client.make({
  id: ClientId.make(generateUUID()),
  name: Client.fields.name.make('Acme, "West"'),
});

const project = {
  ...Project.make({
    id: ProjectId.make(generateUUID()),
    clientId: client.id,
    name: Project.fields.name.make("=HYPERLINK(1)"),
    isBillable: true,
    color: HexColor.make("#ff8800"),
    summary: "",
  }),
  isArchived: false,
  externalProject: null,
};

const activity = Activity.make({
  id: ActivityId.make(generateUUID()),
  name: Activity.fields.name.make("Design"),
});

const catalog = makeReportCatalog({
  projects: [project],
  clients: [client],
  activities: [activity],
});

const entry = (
  startedAt: string,
  stoppedAt: string,
  assignment: Pick<CompletedTimeEntry, "projectId" | "activityId">
) =>
  CompletedTimeEntry.make({
    id: TimeEntryId.make(generateUUID()),
    workspaceMemberId: WorkspaceMemberId.make(generateUUID()),
    startedAt: DateTime.makeUnsafe(startedAt),
    stoppedAt: DateTime.makeUnsafe(stoppedAt),
    ...assignment,
  });

describe("time entries CSV", () => {
  it("writes local times, decimal hours, and escaped, formula-safe names in start order", () => {
    const csv = formatTimeEntriesCsv(
      [
        entry("2026-10-13T08:00:00Z", "2026-10-13T08:20:00Z", {
          projectId: null,
          activityId: null,
        }),
        entry("2026-10-12T07:00:00Z", "2026-10-12T08:30:00Z", {
          projectId: project.id,
          activityId: activity.id,
        }),
      ],
      catalog,
      DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam")
    );

    expect(csv.split("\r\n")).toStrictEqual([
      "Start,Stop,Hours,Project,Client,Activity,Billable",
      `2026-10-12 09:00,2026-10-12 10:30,1.50,'=HYPERLINK(1),"Acme, ""West""",Design,Yes`,
      "2026-10-13 10:00,2026-10-13 10:20,0.33,,,,No",
    ]);
  });
});
