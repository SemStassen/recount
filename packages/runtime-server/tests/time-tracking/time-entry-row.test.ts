import { assert, describe, it } from "@effect/vitest";
import {
  ProjectId,
  TimeEntryId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import {
  CompletedTimeEntry,
  isCompletedTimeEntry,
  isTimer,
  Timer,
} from "@recount/time-tracking";
import { DateTime, Effect, Schema } from "effect";

import { TimeEntryRow } from "../../src/time-tracking/time-entry-row.ts";

const decode = Schema.decodeUnknownSync;
const timeEntryId = decode(TimeEntryId)("01890f47-7c00-7000-8000-000000000001");
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000002");
const workspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-000000000003"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000004");
const startedAt = DateTime.makeUnsafe("2026-07-20T09:00:00Z");
const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");
const timeEntry = {
  id: timeEntryId,
  workspaceMemberId,
  projectId,
  startedAt,
};
const row = (stoppedAtValue: Date | null) => ({
  ...timeEntry,
  workspaceId,
  startedAt: DateTime.toDateUtc(startedAt),
  stoppedAt: stoppedAtValue,
});
const persistedRow = (stoppedAtValue: Date | null) => ({
  ...timeEntry,
  startedAt: DateTime.toDateUtc(startedAt),
  stoppedAt: stoppedAtValue,
});

describe("Time Entry SQL schema", () => {
  it.effect("decodes a null stopped_at row into a Timer", () =>
    Effect.gen(function* () {
      const decoded = yield* Schema.decodeUnknownEffect(TimeEntryRow)(
        row(null)
      );

      assert.isTrue(isTimer(decoded));
      assert.strictEqual(decoded.id, timeEntryId);
      assert.strictEqual(
        DateTime.toEpochMillis(decoded.startedAt),
        DateTime.toEpochMillis(startedAt)
      );
    })
  );

  it.effect(
    "decodes a stopped_at timestamp row into a completed Time Entry",
    () =>
      Effect.gen(function* () {
        const decoded = yield* Schema.decodeUnknownEffect(TimeEntryRow)(
          row(DateTime.toDateUtc(stoppedAt))
        );

        assert.isTrue(isCompletedTimeEntry(decoded));
        if (!isCompletedTimeEntry(decoded)) {
          assert.fail("Expected a completed Time Entry");
        }
        assert.strictEqual(
          DateTime.toEpochMillis(decoded.stoppedAt),
          DateTime.toEpochMillis(stoppedAt)
        );
      })
  );

  it.effect("encodes domain entries without persistence-only fields", () =>
    Effect.gen(function* () {
      const timer = Timer.make({ ...timeEntry, _tag: "Timer" });
      const completedTimeEntry = CompletedTimeEntry.make({
        ...timeEntry,
        _tag: "CompletedTimeEntry",
        stoppedAt,
      });
      const encodedTimer = yield* Schema.encodeEffect(TimeEntryRow)(timer);
      const encodedCompletedTimeEntry =
        yield* Schema.encodeEffect(TimeEntryRow)(completedTimeEntry);

      assert.deepStrictEqual(encodedTimer, persistedRow(null));
      assert.deepStrictEqual(
        encodedCompletedTimeEntry,
        persistedRow(DateTime.toDateUtc(stoppedAt))
      );
      assert.isFalse("_tag" in encodedTimer);
      assert.isFalse("_tag" in encodedCompletedTimeEntry);
      assert.isFalse("workspaceId" in encodedTimer);
    })
  );

  it.effect("rejects a stopped_at timestamp before started_at", () =>
    Effect.gen(function* () {
      const decoded = yield* Schema.decodeUnknownEffect(TimeEntryRow)(
        row(new Date("2026-07-20T08:59:59Z"))
      ).pipe(Effect.result);

      assert.isTrue(decoded._tag === "Failure");
      if (decoded._tag === "Failure") {
        assert.isTrue(Schema.isSchemaError(decoded.failure));
      }
    })
  );

  it.effect("rejects an invalid Time Entry before persistence", () =>
    Effect.gen(function* () {
      const completedTimeEntry = CompletedTimeEntry.make({
        ...timeEntry,
        _tag: "CompletedTimeEntry",
        stoppedAt,
      });
      Object.defineProperty(completedTimeEntry, "stoppedAt", {
        value: DateTime.makeUnsafe("2026-07-20T08:59:59Z"),
      });
      const encoded = yield* Schema.encodeEffect(TimeEntryRow)(
        completedTimeEntry
      ).pipe(Effect.result);

      assert.isTrue(encoded._tag === "Failure");
    })
  );
});
