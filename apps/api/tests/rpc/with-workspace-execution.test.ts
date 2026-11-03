import { describe, expect, expectTypeOf, it } from "@effect/vitest";
import { ClientName, CreateClientCommand } from "@recount/domain/client";
import { WorkspaceActor, UserActor } from "@recount/kernel";
import { ClientQueries } from "@recount/runtime-server/client";
import { seedUser } from "@recount/runtime-server/seed/user";
import { seedWorkspace } from "@recount/runtime-server/seed/workspace";
import { seedWorkspaceMember } from "@recount/runtime-server/seed/workspace-member";
import { CommandDispatcher } from "@recount/runtime-server/sync";
import { makeUserActor } from "@recount/runtime-server/tests/fixtures/user-actor";
import { pgliteRuntimeTestLayer } from "@recount/runtime-server/tests/harness/runtime";
import { Context, Effect } from "effect";

import { withWorkspaceExecution } from "../../src/rpc/with-workspace-execution.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "@recount/api/RequestLabel"
) {}

const createClient = Effect.fn("test.createClient")(function* (name: string) {
  const commandDispatcher = yield* CommandDispatcher;
  const clientQueries = yield* ClientQueries;

  const command = yield* CreateClientCommand.makeEffect({
    input: {
      name: ClientName.make(name),
    },
  });

  yield* commandDispatcher.dispatch(command);

  return yield* clientQueries.getById(command.input.id);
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
          role: "member",
        });

        const { actor: secondWorkspaceActor } = yield* seedWorkspaceMember({
          workspace: yield* seedWorkspace(),
          user: sharedUser,
          role: "member",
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
        }).pipe(Effect.provideService(UserActor, makeUserActor(sharedUser)));
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
