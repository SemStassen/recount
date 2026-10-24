import { Database } from "@recount/db";
import { seedActivity } from "@recount/runtime-server/tests/seed/activity";
import { seedClient } from "@recount/runtime-server/tests/seed/client";
import { seedProject } from "@recount/runtime-server/tests/seed/project";
import { seedCompletedTimeEntry } from "@recount/runtime-server/tests/seed/time-entry";
import { seedUser } from "@recount/runtime-server/tests/seed/user";
import { seedWorkspace } from "@recount/runtime-server/tests/seed/workspace";
import { seedWorkspaceMember } from "@recount/runtime-server/tests/seed/workspace-member";
import type { WorkspaceMemberSeed } from "@recount/runtime-server/tests/seed/workspace-member";
import type { Array } from "effect";
import { DateTime, Effect, Random } from "effect";

import { previewViewers } from "./preview-access.ts";

const weeksOfHistory = 6;

const workdayZone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const team: ReadonlyArray<{
  readonly email: string;
  readonly fullName: string;
  readonly role: Parameters<typeof seedWorkspaceMember>[0]["role"];
}> = [
  ...previewViewers.map((viewer) => ({ ...viewer, role: "owner" as const })),
  { email: "ava@example.com", fullName: "Ava Jansen", role: "admin" },
  { email: "liam@example.com", fullName: "Liam de Vries", role: "member" },
  { email: "noor@example.com", fullName: "Noor Bakker", role: "member" },
];

type TimeEntrySeed = Parameters<typeof seedCompletedTimeEntry>[0];

/** What an entry was spent on; every entry names an Activity, most a Project too. */
type Work = Pick<TimeEntrySeed, "project"> &
  Required<Pick<TimeEntrySeed, "activity">>;

/** Minutes after local midnight, in 15-minute steps like the calendar's. */
const quarterHoursBetween = (from: number, to: number) =>
  Effect.map(Random.nextIntBetween(from / 15, to / 15), (step) => step * 15);

/** Fill one stretch of a workday with back-to-back entries and the odd short break. */
const seedWorkStretch = Effect.fn("seedWorkStretch")(function* ({
  member,
  works,
  day,
  from,
  to,
  now,
}: {
  readonly member: WorkspaceMemberSeed;
  readonly works: Array.NonEmptyReadonlyArray<Work>;
  readonly day: DateTime.Zoned;
  readonly from: number;
  readonly to: number;
  readonly now: DateTime.Utc;
}) {
  const at = (minutes: number) =>
    DateTime.toUtc(
      DateTime.setParts(day, {
        hour: Math.floor(minutes / 60),
        minute: minutes % 60,
      })
    );

  let start = from;

  while (start < to) {
    const stop = Math.min(to, start + (yield* quarterHoursBetween(30, 135)));
    const stoppedAt = at(stop);

    if (DateTime.isGreaterThan(stoppedAt, now)) {
      return;
    }

    const work = yield* Random.choice(works);

    yield* seedCompletedTimeEntry({
      member,
      ...work,
      startedAt: at(start),
      stoppedAt,
    });

    start = stop + ((yield* Random.nextBoolean) ? 0 : 15);
  }
});

/**
 * Fill a new preview database with a demo Workspace: the preview viewers
 * as owners beside a small team, Clients, Projects, Activities, and completed
 * Time Entries on every workday of the past weeks up to now.
 */
export const seedPreviewDatabase = Effect.fn("seedPreviewDatabase")(
  function* () {
    const now = yield* DateTime.now;
    const archivedAt = DateTime.subtract(now, { weeks: 3 });

    const workspace = yield* seedWorkspace({
      name: "Northwind Studio",
      slug: "northwind-studio",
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

    const firstDay = DateTime.startOf(
      DateTime.subtract(today, { weeks: weeksOfHistory }),
      "week",
      { weekStartsOn: 1 }
    );

    for (const { email, fullName, role } of team) {
      const member = yield* seedWorkspaceMember({
        user: yield* seedUser({ email, fullName }),
        workspace,
        role,
        username: email.slice(0, email.indexOf("@")),
      });

      // Each person focuses on a few kinds of client work, plus internal
      // meetings and the occasional entry nobody filed under a Project.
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
        const weekDay = DateTime.getPart(day, "weekDay");

        if (weekDay === 0 || weekDay === 6) {
          continue;
        }

        yield* seedWorkStretch({
          member,
          works,
          day,
          from: yield* quarterHoursBetween(8 * 60 + 30, 9 * 60 + 30),
          to: 12 * 60 + 30,
          now,
        });

        yield* seedWorkStretch({
          member,
          works,
          day,
          from: yield* quarterHoursBetween(13 * 60, 13 * 60 + 30),
          to: yield* quarterHoursBetween(16 * 60 + 30, 18 * 60),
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
