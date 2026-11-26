import { describe, expect, expectTypeOf, it } from "@effect/vitest";
import { Database, sessionsTable, workspaceMembersTable } from "@recount/db";
import { ClientName, CreateClientCommand } from "@recount/domain/client";
import { SyncCommandEnvelope } from "@recount/domain/sync";
import {
  CreateWorkspaceCommand,
  WorkspaceName,
} from "@recount/domain/workspace";
import {
  generateUuid,
  SessionId,
  Slug,
  UserActor,
  WorkspaceActor,
} from "@recount/kernel";
import { Context, DateTime, Effect } from "effect";

import { ClientQueries } from "#capabilities/client";
import { WorkspaceCreationOperations } from "#capabilities/workspace";
import {
  statelessCapabilitiesLayer,
  withUserExecution,
  withWorkspaceExecution,
} from "#execution";
import { CommandDispatcher } from "#sync";

import { seedUser } from "../../seed/user.ts";
import { seedWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { makeUserActor } from "../fixtures/user-actor.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "@recount/runtime-server/RequestLabel"
) {}

const createClient = Effect.fn("test.createClient")(function* (name: string) {
  const commandDispatcher = yield* CommandDispatcher;
  const clientQueries = yield* ClientQueries;

  const command = yield* CreateClientCommand.makeEffect({
    name: ClientName.make(name),
  });

  yield* commandDispatcher.dispatch(SyncCommandEnvelope.make({ command }));

  return yield* clientQueries.getById(command.clientId);
}, withWorkspaceExecution);

const listClients = Effect.fn("test.listClients")(function* (prefix: string) {
  const clientQueries = yield* ClientQueries;

  const requestLabel = yield* RequestLabel;

  return {
    label: `${prefix}${requestLabel}`,
    clients: yield* clientQueries.list,
  };
}, withWorkspaceExecution);

describe(withWorkspaceExecution, () => {
  it.effect(
    "binds reused handlers to each request's actor and preserves extra dependencies",
    () =>
      Effect.gen(function* () {
        const sharedUser = yield* seedUser();

        const { actor: firstWorkspaceActor } = yield* seedWorkspaceMember({
          workspace: yield* seedWorkspace(),
          user: sharedUser,
          role: "admin",
        });

        const { actor: secondWorkspaceActor } = yield* seedWorkspaceMember({
          workspace: yield* seedWorkspace(),
          user: sharedUser,
          role: "admin",
        });

        yield* Effect.gen(function* () {
          const firstClient = yield* createClient("First client").pipe(
            Effect.provideService(WorkspaceActor, firstWorkspaceActor)
          );

          const secondClient = yield* createClient("Second client").pipe(
            Effect.provideService(WorkspaceActor, secondWorkspaceActor)
          );

          // Reuse the same effect, including after another actor has executed it.
          const request = listClients("request:");
          expectTypeOf<
            Extract<Effect.Services<typeof request>, RequestLabel>
          >().toEqualTypeOf<RequestLabel>();
          expectTypeOf<
            Extract<Effect.Services<typeof request>, ClientQueries>
          >().toEqualTypeOf<never>();
          expectTypeOf<
            Extract<Effect.Services<typeof request>, UserActor>
          >().toEqualTypeOf<never>();

          const firstRead = request.pipe(
            Effect.provideService(WorkspaceActor, firstWorkspaceActor),
            Effect.provideService(RequestLabel, "first")
          );

          const secondRead = request.pipe(
            Effect.provideService(WorkspaceActor, secondWorkspaceActor),
            Effect.provideService(RequestLabel, "second")
          );

          const firstResult = {
            label: "request:first",
            clients: [firstClient],
          };

          const secondResult = {
            label: "request:second",
            clients: [secondClient],
          };

          const firstReadResult = yield* firstRead;
          expect(firstReadResult).toStrictEqual(firstResult);
          const secondReadResult = yield* secondRead;
          expect(secondReadResult).toStrictEqual(secondResult);
          const firstRepeatResult = yield* firstRead;
          expect(firstRepeatResult).toStrictEqual(firstResult);

          const concurrentReads = yield* Effect.all([firstRead, secondRead], {
            concurrency: "unbounded",
          });

          expect(concurrentReads).toStrictEqual([firstResult, secondResult]);
        }).pipe(Effect.provide(statelessCapabilitiesLayer));
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

const createWorkspace = Effect.fn("test.createWorkspace")(function* (
  command: CreateWorkspaceCommand
) {
  const workspaceCreationOperations = yield* WorkspaceCreationOperations;

  return yield* workspaceCreationOperations.create(command);
}, withUserExecution);

describe(withUserExecution, () => {
  it.effect(
    "lets users without a membership create Workspaces they then own, binding reused handlers to each user and session",
    () =>
      Effect.gen(function* () {
        const firstSessionId = SessionId.make(generateUuid());
        const secondSessionId = SessionId.make(generateUuid());

        const firstWorkspace = CreateWorkspaceCommand.make({
          name: WorkspaceName.make("First workspace"),
          slug: Slug.make("first-workspace"),
          timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
        });

        const secondWorkspace = CreateWorkspaceCommand.make({
          name: WorkspaceName.make("Second workspace"),
          slug: Slug.make("second-workspace"),
          timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
        });

        const database = yield* Database;
        const firstCreator = yield* seedUser({ fullName: "Alice First" });
        const secondCreator = yield* seedUser({ fullName: "Bob Second" });

        yield* database.drizzle
          .insert(sessionsTable)
          .values(
            [
              { id: firstSessionId, userId: firstCreator.id },
              { id: secondSessionId, userId: secondCreator.id },
            ].map((session) => ({
              ...session,
              sessionToken: generateUuid(),
              expiresAt: new Date("2100-01-01"),
              ipAddress: "127.0.0.1",
              userAgent: "test",
            }))
          )
          .execute();

        for (const [user, sessionId, workspace] of [
          [firstCreator, firstSessionId, firstWorkspace],
          [secondCreator, secondSessionId, secondWorkspace],
        ] as const) {
          yield* createWorkspace(workspace).pipe(
            Effect.provideService(UserActor, makeUserActor(user, { sessionId }))
          );
        }

        const members = yield* database.drizzle
          .select()
          .from(workspaceMembersTable)
          .execute();

        expect(members).toHaveLength(2);
        expect(members).toStrictEqual(
          expect.arrayContaining([
            expect.objectContaining({
              workspaceId: firstWorkspace.workspaceId,
              userId: firstCreator.id,
              username: "Alice",
              role: "owner",
            }),
            expect.objectContaining({
              workspaceId: secondWorkspace.workspaceId,
              userId: secondCreator.id,
              username: "Bob",
              role: "owner",
            }),
          ])
        );

        const sessions = yield* database.drizzle
          .select()
          .from(sessionsTable)
          .execute();

        expect(sessions).toStrictEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: firstSessionId,
              lastActiveWorkspaceId: firstWorkspace.workspaceId,
            }),
            expect.objectContaining({
              id: secondSessionId,
              lastActiveWorkspaceId: secondWorkspace.workspaceId,
            }),
          ])
        );
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
