import { Activity } from "@recount/domain/activity";
import {
  CurrencyCode,
  HourlyRate,
  HourlyRateAmount,
  HourlyRateTarget,
} from "@recount/domain/billing";
import { Client } from "@recount/domain/client";
import { Project } from "@recount/domain/project";
import { makeTimeEntryFixture } from "@recount/domain/tests/fixtures/time-entry";
import type { TimeEntry } from "@recount/domain/time-entry";
import {
  ActivityId,
  ClientId,
  generateUuid,
  HexColor,
  ProjectId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { BigDecimal, DateTime, Option, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { makeReportCatalog } from "./report-catalog.ts";
import { formatTimeEntriesCsv } from "./time-entries-csv.ts";

const client = Client.make({
  id: ClientId.make(generateUuid()),
  name: Client.fields.name.make('Acme, "West"'),
});

const project = {
  ...Project.make({
    id: ProjectId.make(generateUuid()),
    clientId: client.id,
    name: Project.fields.name.make("=HYPERLINK(1)"),
    isBillable: true,
    color: HexColor.make("#ff8800"),
    summary: "",
  }),
  externalProject: null,
};

const activity = Activity.make({
  id: ActivityId.make(generateUuid()),
  name: Activity.fields.name.make("Design"),
});

const noor = {
  id: WorkspaceMemberId.make(generateUuid()),
  username: "noor",
};

const catalogIn = (currency: string, rate: string) =>
  makeReportCatalog({
    workspaceMembers: Option.some([noor]),
    billing: Option.some({
      settings: { currency: CurrencyCode.make(currency) },
      hourlyRates: [
        HourlyRate.make({
          target: HourlyRateTarget.cases.Project.make({
            projectId: project.id,
          }),
          amount: Schema.decodeSync(HourlyRateAmount)(
            BigDecimal.fromStringUnsafe(rate)
          ),
        }),
      ],
    }),
    projects: [project],
    clients: [client],
    activities: [activity],
  });

const entry = (
  startedAt: string,
  stoppedAt: string,
  assignment: Pick<TimeEntry, "projectId" | "activityId">
) =>
  makeTimeEntryFixture({
    workspaceMemberId: noor.id,
    startedAt: DateTime.makeUnsafe(startedAt),
    stoppedAt: DateTime.makeUnsafe(stoppedAt),
    ...assignment,
  });

describe("time entries CSV", () => {
  it("leaves out who logged each entry, rates and amounts when they are hidden", () => {
    const csv = formatTimeEntriesCsv(
      [
        entry("2026-10-12T07:00:00Z", "2026-10-12T08:30:00Z", {
          projectId: project.id,
          activityId: activity.id,
        }),
      ],
      makeReportCatalog({
        billing: Option.none(),
        workspaceMembers: Option.none(),
        projects: [project],
        clients: [client],
        activities: [activity],
      }),
      DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam")
    );

    expect(csv.split("\r\n")).toStrictEqual([
      "Start,Stop,Hours,Project,Client,Activity,Billable",
      `2026-10-12 09:00,2026-10-12 10:30,1.50,'=HYPERLINK(1),"Acme, ""West""",Design,Yes`,
    ]);
  });

  it("writes who logged it, local times, decimal hours, amounts, and escaped, formula-safe names in start order", () => {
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
      catalogIn("EUR", "85.50"),
      DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam")
    );

    expect(csv.split("\r\n")).toStrictEqual([
      "Member,Start,Stop,Hours,Project,Client,Activity,Billable,Rate (EUR),Amount (EUR)",
      `noor,2026-10-12 09:00,2026-10-12 10:30,1.50,'=HYPERLINK(1),"Acme, ""West""",Design,Yes,85.5,128.25`,
      "noor,2026-10-13 10:00,2026-10-13 10:20,0.33,,,,No,,",
    ]);
  });

  it("writes the exact rate and rounds only the amount to the currency", () => {
    const csv = formatTimeEntriesCsv(
      [
        entry("2026-10-12T07:00:00Z", "2026-10-12T08:00:00Z", {
          projectId: project.id,
          activityId: null,
        }),
      ],
      catalogIn("JPY", "100.50"),
      DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam")
    );

    expect(csv.split("\r\n")[1]).toMatch(/,100\.5,101$/u);
  });
});
