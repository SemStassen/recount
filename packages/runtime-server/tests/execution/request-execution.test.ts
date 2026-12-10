import { describe, expect, expectTypeOf, it } from "@effect/vitest";
import { Database, sessionsTable, workspaceMembersTable } from "@recount/db";
import { ClientName, CreateClientCommand } from "@recount/domain/client";
import { WorkspaceName } from "@recount/domain/workspace";
import {
  generateUuid,
  IdempotencyKey,
  SessionId,
  Slug,
  UserActor,
  WorkspaceActor,
} from "@recount/kernel";
import { Context, DateTime, Effect } from "effect";

import { ClientQueries } from "#capabilities/client";
import { WorkspaceCreationOperations } from "#capabilities/workspace";
import { WorkspaceCommandDispatcher } from "#command";
import {
  makeWorkspaceExecution,
  statelessCapabilitiesLayer,
  withUserExecution,
  withWorkspaceExecution,
} from "#execution";

import { seedClient } from "../../seed/client.ts";
import { seedUser } from "../../seed/user.ts";
import { seedWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { makeUserActor } from "../fixtures/user-actor.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "@recount/runtime-server/RequestLabel"
) {}

const createClient = Effect.fn("test.createClient")(function* (name: string) {
  const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;
  const clientQueries = yield* ClientQueries;

  const command = yield* CreateClientCommand.makeEffect({
    name: ClientName.make(name),
  });

  yield* workspaceCommandDispatcher.dispatchSyncGroup({
    idempotencyKey: IdempotencyKey.make(generateUuid()),
    commands: [command],
  });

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

describe("captured Workspace execution", () => {
  it.effect(
    "binds a shared executor to the supplied actor for sequential and concurrent calls",
    () =>
      Effect.gen(function* () {
        const user = yield* seedUser();
        const firstWorkspace = yield* seedWorkspace();
        const secondWorkspace = yield* seedWorkspace();

        const { actor: firstWorkspaceActor } = yield* seedWorkspaceMember({
          workspace: firstWorkspace,
          user,
          role: "admin",
        });

        const { actor: secondWorkspaceActor } = yield* seedWorkspaceMember({
          workspace: secondWorkspace,
          user,
          role: "admin",
        });

        const firstClient = yield* seedClient({ workspace: firstWorkspace });
        const secondClient = yield* seedClient({ workspace: secondWorkspace });

        const execute = yield* makeWorkspaceExecution.pipe(
          Effect.provide(statelessCapabilitiesLayer),
          Effect.provideService(WorkspaceActor, firstWorkspaceActor),
          Effect.provideService(RequestLabel, "registration")
        );

        const request = Effect.gen(function* () {
          const clientQueries = yield* ClientQueries;

          return {
            label: yield* RequestLabel,
            clientIds: (yield* clientQueries.list).map((client) => client.id),
          };
        });

        const first = execute(request);
        expectTypeOf<Effect.Services<typeof first>>().toEqualTypeOf<
          RequestLabel | WorkspaceActor
        >();
        expectTypeOf<
          Extract<
            Effect.Services<typeof makeWorkspaceExecution>,
            WorkspaceActor
          >
        >().toEqualTypeOf<never>();

        const firstRead = first.pipe(
          Effect.provideService(WorkspaceActor, firstWorkspaceActor),
          Effect.provideService(RequestLabel, "first")
        );

        const secondRead = execute(request).pipe(
          Effect.provideService(WorkspaceActor, secondWorkspaceActor),
          Effect.provideService(RequestLabel, "second")
        );

        const expectedFirst = { label: "first", clientIds: [firstClient.id] };

        const expectedSecond = {
          label: "second",
          clientIds: [secondClient.id],
        };

        expect(yield* firstRead).toStrictEqual(expectedFirst);
        expect(yield* secondRead).toStrictEqual(expectedSecond);
        expect(yield* firstRead).toStrictEqual(expectedFirst);
        expect(
          yield* Effect.all([firstRead, secondRead], {
            concurrency: "unbounded",
          })
        ).toStrictEqual([expectedFirst, expectedSecond]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

const createWorkspace = Effect.fn("test.createWorkspace")(function* (
  slug: Slug
) {
  const workspaceCreationOperations = yield* WorkspaceCreationOperations;

  return yield* workspaceCreationOperations.createWorkspace({
    name: WorkspaceName.make("Workspace"),
    slug,
    timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
  });
}, withUserExecution);

describe(withUserExecution, () => {
  it.effect(
    "lets users who are not Workspace Members create Workspaces they then own, binding reused handlers to each user and session",
    () =>
      Effect.gen(function* () {
        const firstSessionId = SessionId.make(generateUuid());
        const secondSessionId = SessionId.make(generateUuid());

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

        const firstWorkspace = yield* createWorkspace(
          Slug.make("first-workspace")
        ).pipe(
          Effect.provideService(
            UserActor,
            makeUserActor(firstCreator, { sessionId: firstSessionId })
          )
        );

        const secondWorkspace = yield* createWorkspace(
          Slug.make("second-workspace")
        ).pipe(
          Effect.provideService(
            UserActor,
            makeUserActor(secondCreator, { sessionId: secondSessionId })
          )
        );

        const workspaceMembers = yield* database.drizzle
          .select()
          .from(workspaceMembersTable)
          .execute();

        expect(workspaceMembers).toHaveLength(2);
        expect(workspaceMembers).toStrictEqual(
          expect.arrayContaining([
            expect.objectContaining({
              workspaceId: firstWorkspace.id,
              userId: firstCreator.id,
              username: "Alice",
              role: "owner",
            }),
            expect.objectContaining({
              workspaceId: secondWorkspace.id,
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
              lastActiveWorkspaceId: firstWorkspace.id,
            }),
            expect.objectContaining({
              id: secondSessionId,
              lastActiveWorkspaceId: secondWorkspace.id,
            }),
          ])
        );
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
