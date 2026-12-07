import { previewViewers } from "@recount/deployment/preview-access";
import type { Activity } from "@recount/domain/activity";
import { HourlyRateTarget } from "@recount/domain/billing";
import { ProjectBudgetRenewal, RetainerFirstDay } from "@recount/domain/budget";
import type { Project } from "@recount/domain/project";
import { SpendTarget, SpendVendor } from "@recount/domain/spend";
import { CalendarDate, HexColor, Weekday } from "@recount/kernel";
import type { WorkspaceRole } from "@recount/kernel";
import { seedActivity } from "@recount/runtime-server/seed/activity";
import { seedClient } from "@recount/runtime-server/seed/client";
import { seedHourlyRate } from "@recount/runtime-server/seed/hourly-rate";
import { seedProject } from "@recount/runtime-server/seed/project";
import { seedProjectBudget } from "@recount/runtime-server/seed/project-budget";
import { seedSpend } from "@recount/runtime-server/seed/spend";
import { seedTimeEntry } from "@recount/runtime-server/seed/time-entry";
import { seedUser } from "@recount/runtime-server/seed/user";
import { seedWorkspace } from "@recount/runtime-server/seed/workspace";
import {
  seedInactiveWorkspaceMember,
  seedWorkspaceMember,
} from "@recount/runtime-server/seed/workspace-member";
import type { SeededWorkspaceMember } from "@recount/runtime-server/seed/workspace-member";
import type { Array } from "effect";
import { DateTime, Duration, Effect, Random } from "effect";

const weeksOfHistory = 6;

const workdayZone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const workspaceMembers: ReadonlyArray<{
  readonly email: string;
  readonly fullName: string;
  readonly role: WorkspaceRole;
}> = [
  ...previewViewers.map((viewer) => ({ ...viewer, role: "owner" as const })),
  { email: "ava@example.com", fullName: "Ava Jansen", role: "admin" },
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
    const offset = yield* randomQuarterHourDuration(
      Duration.zero,
      DateTime.distance(earliest, latest)
    );

    return DateTime.addDuration(earliest, offset);
  }
);

const seedWorkStretch = Effect.fnUntraced(function* ({
  workspaceMember,
  works,
  start,
  end,
  now,
}: {
  readonly workspaceMember: SeededWorkspaceMember;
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

    const work = yield* Random.choice(works);

    yield* seedTimeEntry({
      workspaceMember,
      projectId: work.project?.id ?? null,
      activityId: work.activity.id,
      interval: {
        start: DateTime.toUtc(entryStart),
        end: DateTime.toUtc(entryStop),
      },
    });

    const isBreakNext = yield* Random.nextBoolean;

    entryStart = isBreakNext
      ? DateTime.addDuration(entryStop, Duration.minutes(quarterHourMinutes))
      : entryStop;
  }
});

export const seedPreviewDatabase = Effect.fn("seedPreviewDatabase")(
  function* () {
    const now = yield* DateTime.now;
    const archivedAt = DateTime.subtract(now, { weeks: 3 });

    const workspace = yield* seedWorkspace({
      name: "Northwind Studio",
      slug: "northwind-studio",
      timeZone: DateTime.zoneToString(workdayZone),
    });

    yield* seedHourlyRate({
      workspace,
      target: HourlyRateTarget.cases.Workspace.make({}),
      amount: "95",
    });

    const acme = yield* seedClient({ workspace, name: "Acme Corp" });
    const globex = yield* seedClient({ workspace, name: "Globex" });

    yield* seedHourlyRate({
      workspace,
      target: HourlyRateTarget.cases.Client.make({ clientId: globex.id }),
      amount: "110",
    });

    const initech = yield* seedClient({ workspace, name: "Initech" });
    yield* seedClient({ workspace, name: "Hooli", archivedAt });

    const websiteRedesign = yield* seedProject({
      workspace,
      clientId: acme.id,
      name: "Website redesign",
      color: HexColor.make("#2563eb"),
    });

    const mobileApp = yield* seedProject({
      workspace,
      clientId: acme.id,
      name: "Mobile app",
      color: HexColor.make("#7c3aed"),
    });

    yield* seedHourlyRate({
      workspace,
      target: HourlyRateTarget.cases.Project.make({ projectId: mobileApp.id }),
      amount: "125",
    });

    const brandRefresh = yield* seedProject({
      workspace,
      clientId: globex.id,
      name: "Brand refresh",
      color: HexColor.make("#db2777"),
    });

    const dataMigration = yield* seedProject({
      workspace,
      clientId: initech.id,
      name: "Data migration",
      color: HexColor.make("#ea580c"),
    });

    const internal = yield* seedProject({
      workspace,
      name: "Internal",
      color: HexColor.make("#64748b"),
      isBillable: false,
    });

    yield* seedProjectBudget({
      workspace,
      projectId: websiteRedesign.id,
      amount: "18000",
    });

    yield* seedProjectBudget({
      workspace,
      projectId: brandRefresh.id,
      amount: "16000",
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

    yield* seedInactiveWorkspaceMember({
      workspace,
      email: "sam@example.com",
      username: "Sam Visser",
    });

    const today = DateTime.startOf(DateTime.setZone(now, workdayZone), "day");

    const firstDay = DateTime.subtract(today, { weeks: weeksOfHistory });

    yield* seedProjectBudget({
      workspace,
      projectId: mobileApp.id,
      amount: "6000",
      renewal: ProjectBudgetRenewal.cases.Monthly.make({
        retainerFirstDay: RetainerFirstDay.make(
          DateTime.formatIsoDate(DateTime.startOf(firstDay, "month"))
        ),
      }),
    });

    const startOfMonth = DateTime.startOf(today, "month");

    const thisMonth = {
      firstDay: CalendarDate.make(DateTime.formatIsoDate(startOfMonth)),
      lastDay: CalendarDate.make(
        DateTime.formatIsoDate(
          DateTime.subtract(DateTime.add(startOfMonth, { months: 1 }), {
            days: 1,
          })
        )
      ),
    };

    yield* seedSpend({
      workspace,
      target: SpendTarget.cases.Project.make({ projectId: brandRefresh.id }),
      period: thisMonth,
      amount: "45",
      vendor: SpendVendor.make("Figma"),
    });

    yield* seedSpend({
      workspace,
      target: SpendTarget.cases.Project.make({ projectId: websiteRedesign.id }),
      period: thisMonth,
      amount: "240",
      vendor: SpendVendor.make("Vercel"),
    });

    for (const { email, fullName, role } of workspaceMembers) {
      const workspaceMember = yield* seedWorkspaceMember({
        user: yield* seedUser({ email, fullName }),
        workspace,
        role,
        username: email.slice(0, email.indexOf("@")),
      });

      yield* seedSpend({
        workspace,
        target: SpendTarget.cases.WorkspaceMember.make({
          workspaceMemberId: workspaceMember.activeWorkspaceMember.id,
        }),
        period: thisMonth,
        amount: "20",
        vendor: SpendVendor.make("Cursor"),
      });

      if (role === "admin") {
        yield* seedSpend({
          workspace,
          target: SpendTarget.cases.WorkspaceMember.make({
            workspaceMemberId: workspaceMember.activeWorkspaceMember.id,
          }),
          period: thisMonth,
          amount: "180",
          vendor: SpendVendor.make("Anthropic"),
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
          workspaceMember,
          works,
          start: yield* randomQuarterHourBetween(
            DateTime.setParts(day, { hour: 8, minute: 30 }),
            DateTime.setParts(day, { hour: 9, minute: 30 })
          ),
          end: DateTime.setParts(day, { hour: 12, minute: 30 }),
          now,
        });

        yield* seedWorkStretch({
          workspaceMember,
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
  }
);
