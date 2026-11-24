import { describe, expect, it } from "@effect/vitest";
import {
  CommandId,
  generateUuid,
  VerifiedWorkspaceActor,
  WorkspaceCommand,
  WorkspaceId,
  WorkspaceMemberId,
  workspaceMembersWith,
} from "@recount/kernel";
import type {
  AuthorizationError,
  WorkspaceAccessDeniedError,
  WorkspaceActorShape,
} from "@recount/kernel";
import { Effect, Option, Predicate, Schema } from "effect";

import {
  CommandConflictError,
  CommandLog,
  isSameJson,
  makeCommandDispatcher,
  WorkspaceActorVerifier,
} from "../src/server/index.ts";
import type { LoggedCommand } from "../src/server/index.ts";

const CreateItemCommand = WorkspaceCommand(
  "item/CreateItem",
  {
    name: Schema.String,
    meta: Schema.Struct({ a: Schema.Finite, b: Schema.Finite }),
  },
  { access: workspaceMembersWith("manageProjects"), rejects: [] }
);

const ArchiveItemCommand = WorkspaceCommand(
  "item/ArchiveItem",
  { name: Schema.String },
  { access: workspaceMembersWith("manageProjects"), rejects: [] }
);

const TestSyncCommand = Schema.Union([
  CreateItemCommand,
  ArchiveItemCommand,
]).pipe(Schema.toTaggedUnion("_tag"));

type TestSyncCommand = typeof TestSyncCommand.Type;

interface TestRejectionByTag {
  readonly "item/CreateItem": AuthorizationError;
  readonly "item/ArchiveItem": AuthorizationError;
}

const TestSyncCommandJson = Schema.toCodecJson(TestSyncCommand);
const JsonFromString = Schema.fromJsonString(Schema.Json);

const isJsonRecord = (
  value: Schema.Json
): value is { readonly [key: string]: Schema.Json } => {
  if (!Predicate.isObject(value)) {
    return false;
  }

  return !Array.isArray(value);
};

const reverseTopLevelKeys = (value: Schema.Json): Schema.Json => {
  if (!isJsonRecord(value)) {
    return value;
  }

  const reordered: Record<string, Schema.Json> = {};

  for (const [key, entryValue] of Object.entries(value).toReversed()) {
    reordered[key] = entryValue;
  }

  return reordered;
};

const makeHarness = (
  actorResult: Effect.Effect<WorkspaceActorShape, WorkspaceAccessDeniedError>
) => {
  const entries = new Map<CommandId, LoggedCommand>();

  const applied: Array<{
    readonly command: TestSyncCommand;
    readonly verifiedActor: Option.Option<WorkspaceActorShape>;
  }> = [];

  const commandLog = CommandLog.of({
    find: (commandId) =>
      Effect.succeed(Option.fromNullishOr(entries.get(commandId))),
    append: (entry) =>
      Effect.sync(() => {
        if (entries.has(entry.commandId)) {
          return false;
        }

        entries.set(entry.commandId, {
          workspaceMemberId: entry.workspaceMemberId,
          tag: entry.tag,
          command: reverseTopLevelKeys(entry.command),
        });

        return true;
      }),
  });

  const workspaceActorVerifier = WorkspaceActorVerifier.of({
    verifyActiveActor: actorResult,
  });

  const dispatcher = makeCommandDispatcher<TestSyncCommand, TestRejectionByTag>(
    {
      withWorkspaceTransaction: (effect) => effect,
      commandLog,
      workspaceActorVerifier,
      encodeCommand: (command) =>
        Schema.encodeEffect(TestSyncCommandJson)(command).pipe(Effect.orDie),
      applyCommand: Effect.fnUntraced(function* (command) {
        const verifiedWorkspaceActor = yield* VerifiedWorkspaceActor;

        applied.push({ command, verifiedActor: verifiedWorkspaceActor });
      }),
    }
  );

  return { dispatcher, entries, applied };
};

describe(isSameJson, () => {
  it("compares nested JSON objects regardless of property order", () => {
    const left = Schema.decodeSync(JsonFromString)(
      '{"type":"create","meta":{"a":1,"b":2},"list":[1,{"x":"a","y":"b"}]}'
    );

    const right = Schema.decodeSync(JsonFromString)(
      '{"list":[1,{"y":"b","x":"a"}],"meta":{"b":2,"a":1},"type":"create"}'
    );

    expect(isSameJson(left, right)).toBe(true);
    expect(isSameJson({ a: 1, b: 2 }, { a: 1, b: 3 })).toBe(false);
    expect(isSameJson([1, 2], [2, 1])).toBe(false);
  });
});

describe(makeCommandDispatcher, () => {
  it.effect(
    "returns Duplicate on an exact replay even when stored JSON keys are reordered",
    () =>
      Effect.gen(function* () {
        const actor: WorkspaceActorShape = {
          workspaceId: WorkspaceId.make(generateUuid()),
          workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
          role: "owner",
        };

        const { dispatcher, applied } = makeHarness(Effect.succeed(actor));
        const commandId = CommandId.make(generateUuid());

        const command = CreateItemCommand.make({
          name: "Alpha",
          meta: { a: 1, b: 2 },
        });

        const first = yield* dispatcher.dispatch({ commandId, command });
        const replay = yield* dispatcher.dispatch({ commandId, command });

        expect(first).toBe("Applied");
        expect(replay).toBe("Duplicate");
        expect(applied).toHaveLength(1);
        expect(applied[0]?.verifiedActor).toStrictEqual(Option.some(actor));
      })
  );

  it.effect(
    "fails with CommandConflictError when a commandId is reused with a different payload, tag, or member",
    () =>
      Effect.gen(function* () {
        const workspaceId = WorkspaceId.make(generateUuid());

        const firstActor: WorkspaceActorShape = {
          workspaceId,
          workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
          role: "owner",
        };

        const secondActor: WorkspaceActorShape = {
          workspaceId,
          workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
          role: "owner",
        };

        let currentActor = firstActor;

        const { dispatcher, applied } = makeHarness(
          Effect.sync(() => currentActor)
        );

        const commandId = CommandId.make(generateUuid());

        const original = CreateItemCommand.make({
          name: "Alpha",
          meta: { a: 1, b: 2 },
        });

        yield* dispatcher.dispatch({ commandId, command: original });

        const differentPayload = yield* dispatcher
          .dispatch({
            commandId,
            command: CreateItemCommand.make({
              name: "Beta",
              meta: { a: 1, b: 2 },
            }),
          })
          .pipe(Effect.flip);

        expect(differentPayload).toStrictEqual(
          new CommandConflictError({ commandId })
        );

        const differentTag = yield* dispatcher
          .dispatch({
            commandId,
            command: ArchiveItemCommand.make({ name: "Alpha" }),
          })
          .pipe(Effect.flip);

        expect(differentTag).toStrictEqual(
          new CommandConflictError({ commandId })
        );

        currentActor = secondActor;

        const differentMember = yield* dispatcher
          .dispatch({ commandId, command: original })
          .pipe(Effect.flip);

        expect(differentMember).toStrictEqual(
          new CommandConflictError({ commandId })
        );
        expect(applied).toHaveLength(1);
      })
  );

  it.effect(
    "derives deterministic nested commandIds in withTransaction so retries skip completed steps",
    () =>
      Effect.gen(function* () {
        const actor: WorkspaceActorShape = {
          workspaceId: WorkspaceId.make(generateUuid()),
          workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
          role: "admin",
        };

        const { dispatcher, applied } = makeHarness(Effect.succeed(actor));
        const namespaceUuid = generateUuid();

        const runStep = (stepKey: string, name: string) =>
          dispatcher.withTransaction(
            CreateItemCommand,
            (nestedDispatch) =>
              nestedDispatch(
                CreateItemCommand.make({ name, meta: { a: 1, b: 2 } }),
                stepKey
              ),
            { namespaceUuid }
          );

        const firstReceipt = yield* runStep("project:1", "Alpha");
        const retryReceipt = yield* runStep("project:1", "Alpha");
        const secondStepReceipt = yield* runStep("project:2", "Beta");

        expect(firstReceipt).toBe("Applied");
        expect(retryReceipt).toBe("Duplicate");
        expect(secondStepReceipt).toBe("Applied");
        expect(applied).toHaveLength(2);
      })
  );
});
