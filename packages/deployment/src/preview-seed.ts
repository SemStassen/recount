import { Database } from "@recount/db";
import type { Activity } from "@recount/domain/activity";
import { HourlyRateTarget } from "@recount/domain/billing";
import type { Project } from "@recount/domain/project";
import { Weekday } from "@recount/kernel";
import type { WorkspaceRole } from "@recount/kernel";
import { seedActivity } from "@recount/runtime-server/seed/activity";
import { seedClient } from "@recount/runtime-server/seed/client";
import { seedHourlyRate } from "@recount/runtime-server/seed/hourly-rate";
import { seedProject } from "@recount/runtime-server/seed/project";
import { seedCompletedTimeEntry } from "@recount/runtime-server/seed/time-entry";
import { seedUser } from "@recount/runtime-server/seed/user";
import { seedWorkspace } from "@recount/runtime-server/seed/workspace";
import { seedWorkspaceMember } from "@recount/runtime-server/seed/workspace-member";
import type { WorkspaceMemberSeed } from "@recount/runtime-server/seed/workspace-member";
import type { Array } from "effect";
import { DateTime, Duration, Effect, Random } from "effect";

import { previewViewers } from "./preview-access.ts";

const weeksOfHistory = 6;

const workdayZone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const members: ReadonlyArray<{
  readonly email: string;
  readonly fullName: string;
  readonly role: WorkspaceRole;
  readonly hourlyRate?: string;
}> = [
  ...previewViewers.map((viewer) => ({ ...viewer, role: "owner" as const })),
  {
    email: "ava@example.com",
    fullName: "Ava Jansen",
    role: "admin",
    hourlyRate: "110",
  },
  { email: "liam@example.com", fullName: "Liam de Vries", role: "member" },
  { email: "noor@example.com", fullName: "Noor Bakker", role: "member" },
];

interface Work {
  readonly project?: Project;
  readonly activity: Activity;
}

const quarterHourMinutes = 15;

/** A random Duration between two bounds, in whole quarter hours, as on the calendar grid. */
const randomQuarterHourDuration = (
  shortest: Duration.Duration,
  longest: Duration.Duration
) =>
  Effect.map(
    Random.nextIntBetween(
      Duration.toMinutes(shortest) / quarterHourMinutes,
      Duration.toMinutes(longest) / quarterHourMinutes
    ),
    (quarterHours) => Duration.minutes(quarterHours * quarterHourMinutes)
  );

const randomQuarterHourBetween = Effect.fn("randomQuarterHourBetween")(
  function* (earliest: DateTime.Zoned, latest: DateTime.Zoned) {
    return DateTime.addDuration(
      earliest,
      yield* randomQuarterHourDuration(
        Duration.zero,
        DateTime.distance(earliest, latest)
      )
    );
  }
);

/** Fills one part of a workday with back-to-back entries and some short breaks. */
const seedWorkStretch = Effect.fnUntraced(function* ({
  member,
  works,
  start,
  end,
  now,
}: {
  readonly member: WorkspaceMemberSeed;
  readonly works: Array.NonEmptyReadonlyArray<Work>;
  readonly start: DateTime.Zoned;
  readonly end: DateTime.Zoned;
  readonly now: DateTime.Utc;
}) {
  let entryStart = start;

  while (DateTime.isLessThan(entryStart, end)) {
    const entryLength = yield* randomQuarterHourDuration(
      Duration.minutes(30),
      Duration.minutes(135)
    );

    const entryStop = DateTime.min(
      end,
      DateTime.addDuration(entryStart, entryLength)
    );

    if (DateTime.isGreaterThan(entryStop, now)) {
      return;
    }

    yield* seedCompletedTimeEntry({
      member,
      ...(yield* Random.choice(works)),
      startedAt: DateTime.toUtc(entryStart),
      stoppedAt: DateTime.toUtc(entryStop),
    });

    const isBreakNext = yield* Random.nextBoolean;

    entryStart = isBreakNext
      ? DateTime.addDuration(entryStop, Duration.minutes(quarterHourMinutes))
      : entryStop;
  }
});

/**
 * Fills a new preview database with a demo Workspace. The Workspace has:
 * - the preview viewers as owners, and three other members
 * - Clients, Projects and Activities
 * - completed Time Entries on each workday of the past weeks, up to now
 */
export const seedPreviewDatabase = Effect.fn("seedPreviewDatabase")(
  function* () {
    const now = yield* DateTime.now;
    const archivedAt = DateTime.subtract(now, { weeks: 3 });

    const workspace = yield* seedWorkspace({
      name: "Northwind Studio",
      slug: "northwind-studio",
    });

    yield* seedHourlyRate({
      workspace,
      target: HourlyRateTarget.cases.Workspace.make({}),
      amount: "95",
    });

    const acme = yield* seedClient({ workspace, name: "Acme Corp" });
    const globex = yield* seedClient({ workspace, name: "Globex" });
    const initech = yield* seedClient({ workspace, name: "Initech" });
    yield* seedClient({ workspace, name: "Hooli", archivedAt });

    const websiteRedesign = yield* seedProject({
      workspace,
      client: acme,
      name: "Website redesign",
      color: "#2563eb",
    });

    const mobileApp = yield* seedProject({
      workspace,
      client: acme,
      name: "Mobile app",
      color: "#7c3aed",
    });

    yield* seedHourlyRate({
      workspace,
      target: HourlyRateTarget.cases.Project.make({ projectId: mobileApp.id }),
      amount: "125",
    });

    const brandRefresh = yield* seedProject({
      workspace,
      client: globex,
      name: "Brand refresh",
      color: "#db2777",
    });

    const dataMigration = yield* seedProject({
      workspace,
      client: initech,
      name: "Data migration",
      color: "#ea580c",
    });

    const internal = yield* seedProject({
      workspace,
      name: "Internal",
      color: "#64748b",
      isBillable: false,
    });

    const design = yield* seedActivity({ workspace, name: "Design" });
    const development = yield* seedActivity({ workspace, name: "Development" });
    const meetings = yield* seedActivity({ workspace, name: "Meetings" });
    const research = yield* seedActivity({ workspace, name: "Research" });

    const projectManagement = yield* seedActivity({
      workspace,
      name: "Project management",
    });

    yield* seedActivity({ workspace, name: "Training", archivedAt });

    const clientWork: ReadonlyArray<Work> = [
      { project: websiteRedesign, activity: design },
      { project: websiteRedesign, activity: development },
      { project: mobileApp, activity: development },
      { project: mobileApp, activity: research },
      { project: brandRefresh, activity: design },
      { project: brandRefresh, activity: meetings },
      { project: dataMigration, activity: development },
      { project: dataMigration, activity: projectManagement },
    ];

    const today = DateTime.startOf(DateTime.setZone(now, workdayZone), "day");

    const firstDay = DateTime.subtract(today, { weeks: weeksOfHistory });

    for (const { email, fullName, role, hourlyRate } of members) {
      const member = yield* seedWorkspaceMember({
        user: yield* seedUser({ email, fullName }),
        workspace,
        role,
        username: email.slice(0, email.indexOf("@")),
      });

      if (hourlyRate !== undefined) {
        yield* seedHourlyRate({
          workspace,
          target: HourlyRateTarget.cases.WorkspaceMember.make({
            workspaceMemberId: member.member.id,
          }),
          amount: hourlyRate,
        });
      }

      // Each person does a few kinds of client work. Each person also has
      // internal meetings and some entries with no Project.
      const works: Array.NonEmptyReadonlyArray<Work> = [
        { project: internal, activity: meetings },
        ...(yield* Random.shuffle(clientWork)).slice(0, 3),
        { activity: research },
      ];

      for (
        let day = firstDay;
        DateTime.isLessThanOrEqualTo(day, today);
        day = DateTime.add(day, { days: 1 })
      ) {
        // Effect numbers weekdays from Sunday, the same order as Weekday.
        const weekday = Weekday.literals[DateTime.getPart(day, "weekDay")];

        if (weekday === "saturday" || weekday === "sunday") {
          continue;
        }

        yield* seedWorkStretch({
          member,
          works,
          start: yield* randomQuarterHourBetween(
            DateTime.setParts(day, { hour: 8, minute: 30 }),
            DateTime.setParts(day, { hour: 9, minute: 30 })
          ),
          end: DateTime.setParts(day, { hour: 12, minute: 30 }),
          now,
        });

        yield* seedWorkStretch({
          member,
          works,
          start: yield* randomQuarterHourBetween(
            DateTime.setParts(day, { hour: 13 }),
            DateTime.setParts(day, { hour: 13, minute: 30 })
          ),
          end: yield* randomQuarterHourBetween(
            DateTime.setParts(day, { hour: 16, minute: 30 }),
            DateTime.setParts(day, { hour: 18 })
          ),
          now,
        });
      }
    }
  },
  (effect) =>
    Effect.gen(function* () {
      const database = yield* Database;

      return yield* database.drizzle.transaction(() => effect);
    })
);
