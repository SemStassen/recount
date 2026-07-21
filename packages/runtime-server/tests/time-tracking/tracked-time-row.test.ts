import { assert, describe, it } from "@effect/vitest";
import {
  ProjectId,
  TrackedTimeId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import { TimeEntry, Timer } from "@recount/time-tracking";
import { DateTime, Effect, Schema } from "effect";

import {
  TimeEntryRowPatch,
  TrackedTimeRow,
} from "../../src/time-tracking/tracked-time-row";

const decode = Schema.decodeUnknownSync;
const trackedTimeId = decode(TrackedTimeId)(
  "01890f47-7c00-7000-8000-000000000001"
);
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000002");
const workspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-000000000003"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000004");
const startedAt = DateTime.makeUnsafe("2026-07-20T09:00:00Z");
const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");
const row = (stoppedAtValue: Date | null) => ({
  id: trackedTimeId,
  workspaceId,
  workspaceMemberId,
  projectId,
  startedAt: DateTime.toDateUtc(startedAt),
  stoppedAt: stoppedAtValue,
});

describe("Tracked Time SQL schemas", () => {
  it.effect(
    "decodes a null stopped_at row into a Timer without stoppedAt",
    () =>
      Effect.gen(function* () {
        const decoded = yield* Schema.decodeUnknownEffect(TrackedTimeRow)(
          row(null)
        );

        assert.instanceOf(decoded, Timer);
        assert.strictEqual(decoded._tag, "Timer");
        assert.isFalse("stoppedAt" in decoded);
        assert.strictEqual(decoded.id, trackedTimeId);
        assert.strictEqual(
          DateTime.toEpochMillis(decoded.startedAt),
          DateTime.toEpochMillis(startedAt)
        );
      })
  );

  it.effect("decodes a stopped_at timestamp row into a TimeEntry", () =>
    Effect.gen(function* () {
      const decoded = yield* Schema.decodeUnknownEffect(TrackedTimeRow)(
        row(DateTime.toDateUtc(stoppedAt))
      );

      assert.isTrue(Schema.is(TimeEntry.schema)(decoded));
      assert.strictEqual(decoded._tag, "TimeEntry");
      if (decoded._tag !== "TimeEntry") {
        assert.fail("Expected a Time Entry");
      }
      assert.strictEqual(
        DateTime.toEpochMillis(decoded.stoppedAt),
        DateTime.toEpochMillis(stoppedAt)
      );
    })
  );

  it.effect("encodes domain inserts without persisting the discriminant", () =>
    Effect.gen(function* () {
      const common = {
        id: trackedTimeId,
        workspaceId,
        workspaceMemberId,
        projectId,
        startedAt,
      };
      const encodedTimer = yield* Schema.encodeEffect(TrackedTimeRow)(
        Timer.make(common)
      );
      const timeEntry = yield* TimeEntry.create({ ...common, stoppedAt });
      const encodedTimeEntry =
        yield* Schema.encodeEffect(TrackedTimeRow)(timeEntry);

      assert.deepStrictEqual(encodedTimer, row(null));
      assert.deepStrictEqual(
        encodedTimeEntry,
        row(DateTime.toDateUtc(stoppedAt))
      );
      assert.isFalse("_tag" in encodedTimer);
      assert.isFalse("_tag" in encodedTimeEntry);
    })
  );

  it.effect(
    "preserves absent and explicit null Project assignment patches",
    () =>
      Effect.gen(function* () {
        const sparse = yield* Schema.encodeEffect(TimeEntryRowPatch)(
          TimeEntry.patch.make({ startedAt })
        );
        const unassigned = yield* Schema.encodeEffect(TimeEntryRowPatch)(
          TimeEntry.patch.make({ projectId: null })
        );

        assert.deepStrictEqual(sparse, {
          startedAt: DateTime.toDateUtc(startedAt),
        });
        assert.deepStrictEqual(unassigned, { projectId: null });
      })
  );

  it.effect("rejects a stopped_at timestamp before started_at", () =>
    Effect.gen(function* () {
      const decoded = yield* Schema.decodeUnknownEffect(TrackedTimeRow)(
        row(new Date("2026-07-20T08:59:59Z"))
      ).pipe(Effect.result);

      assert.isTrue(decoded._tag === "Failure");
    })
  );
});
