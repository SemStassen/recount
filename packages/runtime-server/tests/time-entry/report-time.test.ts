import { describe, expect, it } from "@effect/vitest";
import { DateTime, Duration, Effect } from "effect";

import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeEntryQueries } from "../../src/capabilities/time-entry/time-entry-queries.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const at = (time: string) => DateTime.makeUnsafe(`2026-10-09T${time}Z`);

const day = {
  start: at("00:00:00"),
  end: DateTime.makeUnsafe("2026-10-10T00:00:00Z"),
};

const seedTeam = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();

  const admin = yield* seedUserWithWorkspaceMembership({
    workspace,
    role: "admin",
  });

  const member = yield* seedUserWithWorkspaceMembership({
    workspace,
    role: "member",
  });

  const colleague = yield* seedUserWithWorkspaceMembership({
    workspace,
    role: "member",
  });

  const otherColleague = yield* seedUserWithWorkspaceMembership({
    workspace,
    role: "member",
  });

  // Same Project, Activity and duration: only who logged them tells them apart.
  for (const owner of [member, colleague, otherColleague]) {
    yield* seedTimeEntry({
      member: owner,
      startedAt: at("09:00:00"),
      stoppedAt: at("10:00:00"),
    });
  }

  // Starts the day before, so it belongs to that day.
  yield* seedTimeEntry({
    member: colleague,
    startedAt: DateTime.makeUnsafe("2026-10-08T23:00:00Z"),
    stoppedAt: at("01:00:00"),
  });

  // Another Workspace stays out.
  const otherWorkspace = yield* seedWorkspace();

  const outsider = yield* seedUserWithWorkspaceMembership({
    workspace: otherWorkspace,
    role: "admin",
  });

  yield* seedTimeEntry({
    member: outsider,
    startedAt: at("09:00:00"),
    stoppedAt: at("10:00:00"),
  });

  return { admin, member, colleague, otherColleague };
});

const hour = Duration.hours(1);

describe("report time", () => {
  it.effect(
    "groups colleagues' time as one for a Member, so neither names nor row counts reveal who logged it",
    () =>
      Effect.gen(function* () {
        const { member } = yield* seedTeam;

        const { time } = yield* TimeEntryQueries.pipe(
          Effect.flatMap((queries) => queries.listReportTime(day)),
          asWorkspaceMember(member)
        );

        expect(
          time.toSorted((a, b) => Number(a.isOwn) - Number(b.isOwn))
        ).toStrictEqual([
          {
            workspaceMemberId: null,
            isOwn: false,
            projectId: null,
            activityId: null,
            entryDuration: hour,
            entryCount: 2,
          },
          {
            workspaceMemberId: null,
            isOwn: true,
            projectId: null,
            activityId: null,
            entryDuration: hour,
            entryCount: 1,
          },
        ]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("names who logged each entry for an Admin", () =>
    Effect.gen(function* () {
      const { admin, member, colleague, otherColleague } = yield* seedTeam;

      const { time } = yield* TimeEntryQueries.pipe(
        Effect.flatMap((queries) => queries.listReportTime(day)),
        asWorkspaceMember(admin)
      );

      expect(time).toHaveLength(3);
      expect(new Set(time.map((row) => row.workspaceMemberId))).toStrictEqual(
        new Set(
          [member, colleague, otherColleague].map(
            (seed) => seed.activeWorkspaceMember.id
          )
        )
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "tells a Workspace without time apart from a period without time",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const listDay = TimeEntryQueries.pipe(
          Effect.flatMap((queries) => queries.listReportTime(day)),
          asWorkspaceMember(member)
        );

        const beforeAnyTime = yield* listDay;

        expect(beforeAnyTime).toStrictEqual({
          hasTimeEntries: false,
          time: [],
        });

        yield* seedTimeEntry({
          member,
          startedAt: DateTime.makeUnsafe("2026-10-01T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-10-01T10:00:00Z"),
        });

        const quietDay = yield* listDay;

        expect(quietDay).toStrictEqual({ hasTimeEntries: true, time: [] });
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "exports only a Member's own entries and everyone's for an Admin",
    () =>
      Effect.gen(function* () {
        const { admin, member } = yield* seedTeam;

        const exportFor = (seed: typeof member) =>
          TimeEntryQueries.pipe(
            Effect.flatMap((queries) => queries.listForExport(day)),
            asWorkspaceMember(seed)
          );

        const memberExport = yield* exportFor(member);
        const adminExport = yield* exportFor(admin);

        expect(
          memberExport.map((entry) => entry.workspaceMemberId)
        ).toStrictEqual([member.activeWorkspaceMember.id]);
        expect(adminExport).toHaveLength(3);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
