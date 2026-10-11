import { expect, it } from "@effect/vitest";
import { UuidGenerator, Slug, TimeEntryId } from "@recount/kernel";
import { CreateActivityCommand } from "@recount/modules/activity";
import { CreateClientCommand } from "@recount/modules/client";
import { CreateProjectCommand } from "@recount/modules/project";
import {
  CreateCompletedTimeEntryCommand,
  StartTimerCommand,
} from "@recount/modules/time-tracking";
import type { SchemaIssue } from "effect";
import { DateTime, Effect, Redacted, Ref, Schema } from "effect";

import { CreateLinearIntegrationCommand } from "../../src/modules/integrations/commands.ts";
import { LinearCredentials } from "../../src/modules/integrations/providers/linear/linear-credentials.ts";
import { CreateWorkspaceCommand } from "../../src/modules/workspace/commands.ts";

const firstId = "019a0000-0000-7000-8000-000000000001";

const startedAt = DateTime.makeUnsafe("2026-10-11T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-11T10:00:00Z");

it.effect(
  "all create Commands consume the injected UUIDv7 generator lazily",
  () =>
    Effect.gen(function* () {
      const counter = yield* Ref.make(0);

      const next = Ref.updateAndGet(counter, (value) => value + 1).pipe(
        Effect.map(
          (value) =>
            `019a0000-0000-7000-8000-${String(value).padStart(12, "0")}`
        )
      );

      const commands: Array<
        Effect.Effect<{ readonly id: string }, SchemaIssue.Issue>
      > = [
        CreateActivityCommand.makeEffect({
          name: CreateActivityCommand.fields.name.make("Development"),
        }),
        CreateClientCommand.makeEffect({
          name: CreateClientCommand.fields.name.make("Client"),
        }),
        CreateProjectCommand.makeEffect({
          name: CreateProjectCommand.fields.name.make("Project"),
        }),
        StartTimerCommand.makeEffect({ startedAt }),
        CreateCompletedTimeEntryCommand.makeEffect({ startedAt, stoppedAt }),
        CreateWorkspaceCommand.makeEffect({
          name: "Workspace",
          slug: Slug.make("workspace"),
        }),
        CreateLinearIntegrationCommand.makeEffect({
          provider: "linear",
          credentials: LinearCredentials.make(
            Redacted.make({ apiKey: "test-api-key" })
          ),
        }),
      ];

      expect(yield* Ref.get(counter)).toBe(0);

      const generated = yield* Effect.forEach(
        commands,
        (command) => command.pipe(Effect.map((value) => value.id)),
        { concurrency: 1 }
      ).pipe(Effect.provideService(UuidGenerator, { next }));

      expect(generated).toStrictEqual(
        Array.from(
          { length: commands.length },
          (_, index) =>
            `019a0000-0000-7000-8000-${String(index + 1).padStart(12, "0")}`
        )
      );
      expect(yield* Ref.get(counter)).toBe(commands.length);
    })
);

it.effect("supplied IDs and decoded Commands never resample defaults", () =>
  Effect.gen(function* () {
    const command = yield* StartTimerCommand.makeEffect({
      id: TimeEntryId.make(firstId),
      startedAt,
    });

    const encoded = yield* Schema.encodeEffect(StartTimerCommand)(command);
    const decoded = yield* Schema.decodeEffect(StartTimerCommand)(encoded);

    expect(decoded).toStrictEqual(command);
    expect(command.id).toBe(firstId);

    const missingId = yield* Schema.decodeUnknownEffect(StartTimerCommand)({
      startedAt: encoded.startedAt,
      projectId: null,
      activityId: null,
    }).pipe(Effect.exit);

    expect(missingId._tag).toBe("Failure");
  }).pipe(
    Effect.provideService(UuidGenerator, {
      next: Effect.die("Unexpected ID generation"),
    })
  )
);
