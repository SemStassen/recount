import { describe, expect, it } from "@effect/vitest";
import {
  Database,
  idempotentResponsesTable,
  workspaceMembersTable,
} from "@recount/db";
import {
  WorkspaceCommand,
  workspaceCommandsByTag,
} from "@recount/domain/command";
import type { CommandEnvelope } from "@recount/domain/command";
import type { Workspace } from "@recount/domain/workspace";
import {
  generateUuid,
  IdempotencyConflictError,
  IdempotencyKey,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import type { WorkspaceRole } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq, inArray } from "drizzle-orm";
import {
  Arbitrary,
  Array,
  Cause,
  Config,
  Effect,
  Exit,
  Layer,
  Option,
  Predicate,
  Random,
  Record,
  Redacted,
  Schema,
} from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { LinearApiClient } from "#capabilities/connector/adapters";
import { WorkspaceCommandDispatcher } from "#command";
import { Encryption } from "#encryption";
import { FileStorage } from "#file-storage";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  makeSignedUpload,
  pgliteRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

type CommandTag = WorkspaceCommand["_tag"];

// Every tag gets `leastRounds` Commands, a tag that makes entities gets `makingRounds` and goes on
// until every tag has applied, and a tag that has not applied yet gets more, up to `mostRounds`.
const leastRounds = 4;
const makingRounds = 12;
const mostRounds = 40;

const CommandJson = Schema.toCodecJson(WorkspaceCommand);

// Float answers with an empty account and every other Import Source refuses the key, so an
// Import either applies with nothing to import or is rejected.
const externalServicesLayer = Layer.mergeAll(
  Layer.succeed(
    Mailer,
    Mailer.of({
      ...unexpectedMailer,
      sendWorkspaceInvitation: () => Effect.void,
      sendWorkspaceMemberSuspended: () => Effect.void,
    })
  ),
  Layer.succeed(
    FileStorage,
    FileStorage.of({
      createSignedUploadUrl: ({ key }) =>
        makeSignedUpload(`https://files.example.com/${key}`),
      get: () => Effect.succeedNone,
    })
  ),
  Layer.succeed(
    LinearApiClient,
    LinearApiClient.of(() => ({
      getOrganization: Effect.succeed({ id: "linear-organization" }),
      listActiveProjects: Effect.succeed([]),
    }))
  ),
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) => {
      if (url.host === "api.float.com") {
        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            Response.json([], {
              headers: { "x-pagination-page-count": "1" },
            })
          )
        );
      }

      return Effect.succeed(
        HttpClientResponse.fromWeb(request, new Response(null, { status: 403 }))
      );
    })
  ),
  Encryption.layer({
    key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
  })
);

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
  toString: (field: string, text: string) => string | null
): Schema.Json => {
  if (Predicate.isString(json)) {
    return toString("", json);
  }

  if (Array.isArray<Schema.Json>(json)) {
    return json.map((item) => mapStrings(item, toString));
  }

  if (!isJsonObject(json)) {
    return json;
  }

  return Record.mapEntries(json, (value, field) => {
    if (Predicate.isString(value)) {
      return [toStorable(field), toString(field, value)];
    }

    return [toStorable(field), mapStrings(value, toString)];
  });
};

/** The plaintext of every `Redacted` value in a Command. */
const plaintextsOf = (command: WorkspaceCommand): ReadonlyArray<unknown> => {
  const plaintexts: Array<unknown> = [];
  const pending: Array<unknown> = [command];
  const visited = new Set<unknown>();

  while (pending.length > 0) {
    const value = pending.pop();

    if (Redacted.isRedacted(value)) {
      plaintexts.push(Redacted.value(value));
    } else if (Predicate.isObjectOrArray(value) && !visited.has(value)) {
      visited.add(value);
      pending.push(
        ...(Predicate.isIterable(value) ? value : Object.values(value))
      );
    }
  }

  return plaintexts;
};

/** The id fields that name the entity the Command makes: of its own entity, with a generated default. */
const madeIdFields = (tag: CommandTag) => {
  const [tagEntity = ""] = tag.split("/");

  return new Set(
    workspaceCommandsByTag[tag].ast.propertySignatures.flatMap(
      ({ name, type }) => {
        if (
          !Predicate.isString(name) ||
          !name.endsWith("Id") ||
          entityOf(name.slice(0, -2)) !== entityOf(tagEntity) ||
          type.context?.constructorDefault === undefined
        ) {
          return [];
        }

        return [name];
      }
    )
  );
};

const roles: ReadonlyArray<WorkspaceRole> = ["owner", "admin", "member"];

const seedActor = Effect.fnUntraced(function* (
  workspace: Workspace,
  role: WorkspaceRole
) {
  const member = yield* seedUserWithWorkspaceMembership({ workspace, role });

  return {
    member,
    dispatcher: yield* WorkspaceCommandDispatcher.pipe(
      asWorkspaceMember(member)
    ),
  };
});

const storedEntries = Effect.fnUntraced(function* (
  idempotencyKey: IdempotencyKey
) {
  const database = yield* Database;

  return yield* database.drizzle
    .select({ response: idempotentResponsesTable.response })
    .from(idempotentResponsesTable)
    .where(eq(idempotentResponsesTable.idempotencyKey, idempotencyKey))
    .execute();
});

describe("Command conformance", () => {
  it.effect(
    "answers every Workspace Command as it declares, refuses it as its access does and to an owner of another Workspace, stores its idempotent response once and keeps its secrets out",
    () =>
      Effect.gen(function* () {
        // The gate runs one fixed seed, so only a code change turns it red. Set COMMAND_FUZZ_SEED to
        // explore other seeds.
        const seed = yield* Config.Int("COMMAND_FUZZ_SEED").pipe(
          Config.withDefault(7919)
        );

        yield* Effect.gen(function* () {
          const random = yield* Random.Random;
          const database = yield* Database;
          const workspace = yield* seedWorkspace();

          const actors = yield* Effect.forEach(roles, (role) =>
            seedActor(workspace, role)
          );

          const intruder = yield* seedActor(yield* seedWorkspace(), "owner");

          // A reference that the Command does not need, such as an Import's link to a Client that
          // the account no longer has, may stay unread.
          const sendAsIntruder = Effect.fnUntraced(function* (
            command: WorkspaceCommand,
            referenced: ReadonlyArray<string>,
            replay: string
          ) {
            const tag = command._tag;

            const exit = yield* Effect.exit(
              intruder.dispatcher.dispatch({
                idempotencyKey: IdempotencyKey.make(generateUuid()),
                command,
              })
            );

            const isRefused = Option.exists(
              Exit.findErrorOption(exit),
              Schema.is(workspaceCommandsByTag[tag].error)
            );

            if (referenced.includes(entityOf(tag.split("/")[0] ?? ""))) {
              expect(
                isRefused,
                `${tag} changed another Workspace's record. ${replay}`
              ).toBe(true);

              return;
            }

            expect(
              isRefused || Exit.isSuccess(exit),
              `${tag} died on another Workspace's record. ${replay}`
            ).toBe(true);
          });

          const knownIds = new Map<string, ReadonlyArray<string>>([
            [
              "workspacemember",
              actors.map(({ member }) => member.activeWorkspaceMember.id),
            ],
          ]);

          // A Command that suspends, removes or changes the role of an actor takes its access.
          const lostActors = Effect.fnUntraced(function* () {
            const rows = yield* database.drizzle
              .select({
                id: workspaceMembersTable.id,
                status: workspaceMembersTable.status,
                role: workspaceMembersTable.role,
              })
              .from(workspaceMembersTable)
              .where(
                inArray(
                  workspaceMembersTable.id,
                  actors.map(({ member }) => member.activeWorkspaceMember.id)
                )
              )
              .execute();

            return new Set(
              actors.flatMap(({ member }, index) => {
                const { id, role } = member.activeWorkspaceMember;
                const row = rows.find((candidate) => candidate.id === id);

                if (row?.status === "active" && row.role === role) {
                  return [];
                }

                return [index];
              })
            );
          });

          const replaceActors = Effect.fnUntraced(function* (
            indexes: ReadonlySet<number>
          ) {
            for (const index of indexes) {
              const role = actors[index]?.member.activeWorkspaceMember.role;

              if (role !== undefined) {
                const replacement = yield* seedActor(workspace, role);

                actors[index] = replacement;
                knownIds.set("workspacemember", [
                  ...(knownIds.get("workspacemember") ?? []),
                  replacement.member.activeWorkspaceMember.id,
                ]);
              }
            }
          });

          const pickActor = () => {
            const draw = random.nextDoubleUnsafe();

            if (draw < 0.7) {
              return 0;
            }

            if (draw < 0.85) {
              return 1;
            }

            return 2;
          };

          const tags = Record.keys(workspaceCommandsByTag);

          const samples = new Map(
            yield* Effect.forEach(tags, (tag, index) =>
              Arbitrary.sampleEffect(
                Arbitrary.schema(workspaceCommandsByTag[tag]),
                {
                  count: mostRounds,
                  seed: seed + index,
                }
              ).pipe(Effect.map((commands) => [tag, commands] as const))
            )
          );

          const otherTagCommand = (tag: CommandTag) =>
            tags.flatMap((other) =>
              other === tag ? [] : (samples.get(other) ?? [])
            )[0];

          // Another Command can delete what these made, so they keep making entities to refer to.
          const makesEntities = new Set(
            tags.filter((tag) => madeIdFields(tag).size > 0)
          );

          const exercised = new Set<CommandTag>();
          const applied = new Set<CommandTag>();
          let otherTagConflicts = 0;
          let otherMemberConflicts = 0;

          const isDone = (tag: CommandTag, round: number) => {
            if (!applied.has(tag) || round < leastRounds) {
              return false;
            }

            if (!makesEntities.has(tag)) {
              return true;
            }

            return round >= makingRounds && applied.size === tags.length;
          };

          // Ids, secrets and storable text replace what the generator chose.
          const prepare = Effect.fnUntraced(function* (
            generated: WorkspaceCommand
          ) {
            const madeFields = madeIdFields(generated._tag);
            const made: Array<readonly [string, string]> = [];
            const referenced: Array<string> = [];

            const secrets = new Map(
              plaintextsOf(generated).map((plaintext) => [
                plaintext,
                `secret-${generateUuid()}`,
              ])
            );

            const json = mapStrings(
              yield* Schema.encodeEffect(CommandJson)(generated),
              (field, text) => {
                const secret = secrets.get(text);

                if (secret !== undefined) {
                  return secret;
                }

                if (!field.endsWith("Id") || field.startsWith("external")) {
                  return toStorable(text);
                }

                // A File id that does not exist dies on its foreign key.
                if (field.endsWith("FileId")) {
                  return null;
                }

                const fieldEntity = entityOf(field.slice(0, -2));

                // A new entity keeps its new id: an id that is in use dies on the primary key.
                if (madeFields.has(field)) {
                  made.push([fieldEntity, text]);

                  return text;
                }

                const ids = knownIds.get(fieldEntity) ?? [];

                // One reference in six keeps its generated id, which points at nothing.
                const known =
                  ids[Math.floor(random.nextDoubleUnsafe() * ids.length * 1.2)];

                if (known === undefined) {
                  return text;
                }

                referenced.push(fieldEntity);

                return known;
              }
            );

            return {
              command: yield* Schema.decodeEffect(CommandJson)(json),
              json,
              made,
              referenced,
            };
          });

          for (const round of Array.range(0, mostRounds - 1)) {
            for (const tag of tags) {
              const generated = samples.get(tag)?.[round];

              if (generated === undefined || isDone(tag, round)) {
                continue;
              }

              const { command, json, made, referenced } =
                yield* prepare(generated);

              const schema = workspaceCommandsByTag[tag];

              const envelope: CommandEnvelope = {
                idempotencyKey: IdempotencyKey.make(generateUuid()),
                command,
              };

              const actorIndex = pickActor();
              const actor = actors[actorIndex];

              if (actor === undefined) {
                expect.fail(`No actor at ${actorIndex}`);
              }

              const replay = `Replay with COMMAND_FUZZ_SEED=${seed}.\n${JSON.stringify(json)}`;

              exercised.add(tag);

              // The intruder goes first, so a Command it is refused leaves the id it makes free.
              if (referenced.length > 0) {
                yield* sendAsIntruder(command, referenced, replay);
              }

              const refusal = yield* schema.access
                .authorize(actor.member.actor)
                .pipe(Effect.flip, Effect.option);

              const exit = yield* Effect.exit(
                actor.dispatcher.dispatch(envelope)
              );

              if (Option.isSome(refusal)) {
                expect(
                  Exit.findErrorOption(exit),
                  `${tag} is not refused as its access refuses the ${actor.member.actor.role}. ${replay}`
                ).toStrictEqual(refusal);
              }

              if (Exit.isFailure(exit)) {
                const error = Cause.findErrorOption(exit.cause);

                if (
                  Option.isNone(error) ||
                  !Schema.is(schema.error)(error.value)
                ) {
                  expect.fail(
                    `${tag} failed outside its declared errors. ${replay}\n${Cause.pretty(exit.cause)}`
                  );
                }

                expect(
                  yield* storedEntries(envelope.idempotencyKey),
                  `${tag} stored a response for a Command that failed. ${replay}`
                ).toStrictEqual([]);

                continue;
              }

              expect(
                Schema.is(schema.success)(exit.value),
                `${tag} answered outside its success. ${replay}`
              ).toBe(true);

              applied.add(tag);

              for (const [entity, id] of made) {
                knownIds.set(entity, [...(knownIds.get(entity) ?? []), id]);
              }

              const lost = yield* lostActors();

              const assertReplay = Effect.fnUntraced(function* (
                isLost: boolean
              ) {
                if (isLost) {
                  const replayError = yield* actor.dispatcher
                    .dispatch(envelope)
                    .pipe(Effect.flip);

                  expect(
                    Schema.is(WorkspaceAccessDeniedError)(replayError) ||
                      Schema.is(WorkspaceBusyError)(replayError),
                    `${tag} replayed for an actor that lost its access. ${replay}`
                  ).toBe(true);

                  return;
                }

                expect(
                  yield* actor.dispatcher.dispatch(envelope),
                  `${tag} answered a replay with another result. ${replay}`
                ).toStrictEqual(exit.value);
              });

              yield* assertReplay(lost.has(actorIndex));

              const entries = yield* storedEntries(envelope.idempotencyKey);

              expect(
                entries,
                `${tag} did not store one idempotent response. ${replay}`
              ).toHaveLength(1);

              const stored = JSON.stringify(entries[0]?.response);

              for (const plaintext of plaintextsOf(command)) {
                expect(
                  stored,
                  `${tag} stored a secret. ${replay}`
                ).not.toContain(plaintext);
              }

              const conflict = new IdempotencyConflictError({
                idempotencyKey: envelope.idempotencyKey,
              });

              const assertReusedKeyRefusal = Effect.fnUntraced(function* (
                targetActor: (typeof actors)[number],
                reusedEnvelope: CommandEnvelope,
                label: string
              ) {
                const accessRefusal = yield* workspaceCommandsByTag[
                  reusedEnvelope.command._tag
                ].access
                  .authorize(targetActor.member.actor)
                  .pipe(Effect.flip, Effect.option);

                const actualError = yield* targetActor.dispatcher
                  .dispatch(reusedEnvelope)
                  .pipe(Effect.flip);

                if (Option.isSome(accessRefusal)) {
                  expect(
                    actualError,
                    `${tag} exposed idempotency conflict to unauthorized ${label}. ${replay}`
                  ).toStrictEqual(accessRefusal.value);

                  return 0;
                }

                expect(
                  actualError,
                  `${tag} reused its key ${label}. ${replay}`
                ).toStrictEqual(conflict);

                return 1;
              });

              const other = otherTagCommand(tag);

              // An actor without access is refused before its idempotency key is read.
              if (!lost.has(actorIndex) && other !== undefined) {
                otherTagConflicts += yield* assertReusedKeyRefusal(
                  actor,
                  {
                    idempotencyKey: envelope.idempotencyKey,
                    command: other,
                  },
                  `under another operation (${other._tag})`
                );
              }

              const otherActor = actors.find(
                (_, index) => index !== actorIndex && !lost.has(index)
              );

              if (otherActor !== undefined) {
                otherMemberConflicts += yield* assertReusedKeyRefusal(
                  otherActor,
                  envelope,
                  `as another member (${otherActor.member.actor.role})`
                );
              }

              yield* replaceActors(lost);
            }
          }

          expect([...exercised].toSorted()).toStrictEqual([...tags].toSorted());

          expect(
            tags.filter((tag) => !applied.has(tag)),
            `Every Command applies once or more. Replay with COMMAND_FUZZ_SEED=${seed}.`
          ).toStrictEqual([]);

          expect(otherTagConflicts).toBeGreaterThan(0);
          expect(otherMemberConflicts).toBeGreaterThan(0);
        }).pipe(
          Random.withSeed(seed),
          Effect.provide([pgliteRuntimeTestLayer, externalServicesLayer])
        );
      }),
    20_000
  );
});
