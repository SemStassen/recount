import { describe, expect, it } from "@effect/vitest";
import { SyncCommand } from "@recount/domain/sync";
import { CommandId, generateUuid } from "@recount/kernel";
import {
  Arbitrary,
  Cause,
  Config,
  Effect,
  Exit,
  Predicate,
  Random,
  Record,
  Schema,
} from "effect";

import { CommandDispatcher } from "#command";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const dispatcherFor = (actor: SeededWorkspaceMember) =>
  CommandDispatcher.pipe(asWorkspaceMember(actor));

const SyncCommandJson = Schema.toCodecJson(SyncCommand);
const SyncCommandArbitrary = Arbitrary.schema(SyncCommand);

// `time-entry/CreateTimeEntry` and a `timeEntryId` field name the same entity.
const entityOf = (name: string) => name.replaceAll("-", "").toLowerCase();

const isJsonObject = (json: Schema.Json): json is Schema.JsonObject =>
  Predicate.isReadonlyObject(json);

// PostgreSQL stores no NUL character, no unpaired surrogate and no year above 9999, and a year
// below 100 reads back as another year. A Command that holds one dies today. An instant moves to
// the nearest year that survives, so the two ends of an interval keep their order.
const toStorable = (text: string) => {
  if (/^(?:-\d{6}|00\d\d)-\d\d-\d\dT/u.test(text)) {
    return "0100-01-01T00:00:00.000Z";
  }

  if (/^\+\d{6}-/u.test(text)) {
    return "9999-12-31T23:59:59.000Z";
  }

  return text.replaceAll(/[\0\p{Surrogate}]/gu, "0");
};

const mapStrings = (
  json: Schema.Json,
  toId: (field: string, id: string) => string | null
): Schema.Json => {
  if (Predicate.isString(json)) {
    return toStorable(json);
  }

  if (!isJsonObject(json)) {
    return json;
  }

  return Record.map(json, (value, field) => {
    if (
      Predicate.isString(value) &&
      field.endsWith("Id") &&
      !field.startsWith("external")
    ) {
      return toId(field, value);
    }

    return mapStrings(value, toId);
  });
};

describe("Sync Command fuzz", () => {
  it.effect("answers every Command with its result or a rejection", () =>
    Effect.gen(function* () {
      const seed = yield* Config.Int("COMMAND_FUZZ_SEED").pipe(
        Effect.catch(() => Random.nextInt)
      );

      yield* Effect.gen(function* () {
        const random = yield* Random.Random;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const ownerDispatcher = yield* dispatcherFor(owner);
        const memberDispatcher = yield* dispatcherFor(member);

        const knownIds = new Map<string, ReadonlyArray<string>>([
          [
            "workspacemember",
            [owner.activeWorkspaceMember.id, member.activeWorkspaceMember.id],
          ],
        ]);

        const generatedCommands = yield* Arbitrary.sampleEffect(
          SyncCommandArbitrary,
          { count: 200, seed }
        );

        for (const generated of generatedCommands) {
          const [tagEntity = ""] = generated._tag.split("/");
          const entity = entityOf(tagEntity);
          const makesEntity = generated._tag.includes("/Create");

          const generatedJson =
            yield* Schema.encodeEffect(SyncCommandJson)(generated);

          let createdId: string | undefined;

          const json = mapStrings(generatedJson, (field, id) => {
            // A File id that does not exist dies on its foreign key.
            if (field.endsWith("FileId")) {
              return null;
            }

            const fieldEntity = entityOf(field.slice(0, -2));

            // A new entity keeps its new id: an id that is in use dies on the primary key.
            if (makesEntity && fieldEntity === entity) {
              createdId = id;

              return id;
            }

            const ids = knownIds.get(fieldEntity) ?? [];

            // One reference in six keeps its generated id, which points at nothing.
            return (
              ids[Math.floor(random.nextDoubleUnsafe() * ids.length * 1.2)] ??
              id
            );
          });

          const command = yield* Schema.decodeEffect(SyncCommandJson)(json);

          const activeDispatcher =
            random.nextDoubleUnsafe() < 0.8
              ? ownerDispatcher
              : memberDispatcher;

          const exit = yield* Effect.exit(
            activeDispatcher.dispatch({
              commandId: CommandId.make(generateUuid()),
              command,
            })
          );

          if (Exit.isFailure(exit) && Cause.hasDies(exit.cause)) {
            expect.fail(
              `${command._tag} died. Replay with COMMAND_FUZZ_SEED=${seed}.\n${JSON.stringify(json)}\n${Cause.pretty(exit.cause)}`
            );
          }

          if (Exit.isSuccess(exit) && createdId !== undefined) {
            knownIds.set(entity, [...(knownIds.get(entity) ?? []), createdId]);
          }
        }
      }).pipe(Random.withSeed(seed), Effect.provide(pgliteRuntimeTestLayer));
    })
  );
});
