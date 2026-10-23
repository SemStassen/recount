import {
  Client,
  ClientOperations,
  ClientName,
  CreateClientCommand,
} from "@recount/domain/client";
import { WorkspaceActor, UserActor } from "@recount/kernel";
import { ClientQueries } from "@recount/runtime-server/client";
import {
  makeUserActorFixture,
  makeUserFixture,
  givenUser,
} from "@recount/runtime-server/tests/fixtures/user";
import {
  makeWorkspaceFixture,
  givenWorkspace,
} from "@recount/runtime-server/tests/fixtures/workspace";
import {
  makeWorkspaceActorFixture,
  makeWorkspaceMemberFixture,
  givenWorkspaceMember,
} from "@recount/runtime-server/tests/fixtures/workspace-member";
import { makeRuntimeTestHarness } from "@recount/runtime-server/tests/harness/runtime";
import { Context, Effect } from "effect";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { withWorkspaceExecution } from "../../src/rpc/with-workspace-execution.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "test/RequestLabel"
) {}

const createClient = withWorkspaceExecution(
  Effect.fn("test.createClient")(function* (name: string) {
    const clientOperations = yield* ClientOperations;

    const command = yield* CreateClientCommand.makeEffect({
      name: ClientName.make(name),
    });

    return yield* clientOperations.create(Client.make(command));
  })
);

const listClients = withWorkspaceExecution(
  Effect.fn("test.listClients")(function* (prefix: string) {
    const clientQueries = yield* ClientQueries;

    const label = yield* RequestLabel;

    return { label: `${prefix}${label}`, clients: yield* clientQueries.list };
  })
);

describe(withWorkspaceExecution, () => {
  it("binds reused handlers to each request's actor and preserves extra dependencies", async () => {
    const firstWorkspace = makeWorkspaceFixture({ name: "First" });
    const secondWorkspace = makeWorkspaceFixture({ name: "Second" });
    const user = makeUserFixture();

    const firstMember = makeWorkspaceMemberFixture({ user });
    const secondMember = makeWorkspaceMemberFixture({ user });

    const harness = makeRuntimeTestHarness({
      given: [
        givenWorkspace(firstWorkspace),
        givenWorkspace(secondWorkspace),
        givenUser(user),
        givenWorkspaceMember({
          workspace: firstWorkspace,
          member: firstMember,
        }),
        givenWorkspaceMember({
          workspace: secondWorkspace,
          member: secondMember,
        }),
      ],
    });

    await Effect.runPromise(
      Effect.gen(function* () {
        const first = makeWorkspaceActorFixture({
          workspace: firstWorkspace,
          member: firstMember,
        });

        const second = makeWorkspaceActorFixture({
          workspace: secondWorkspace,
          member: secondMember,
        });

        const firstClient = yield* createClient("First client").pipe(
          Effect.provideService(WorkspaceActor, first)
        );

        const secondClient = yield* createClient("Second client").pipe(
          Effect.provideService(WorkspaceActor, second)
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
          Effect.provideService(WorkspaceActor, first),
          Effect.provideService(RequestLabel, "first")
        );

        const secondRead = request.pipe(
          Effect.provideService(WorkspaceActor, second),
          Effect.provideService(RequestLabel, "second")
        );

        const firstResult = { label: "request:first", clients: [firstClient] };

        const secondResult = {
          label: "request:second",
          clients: [secondClient],
        };

        expect(yield* firstRead).toStrictEqual(firstResult);
        expect(yield* secondRead).toStrictEqual(secondResult);
        expect(yield* firstRead).toStrictEqual(firstResult);

        const concurrentReads = yield* Effect.all([firstRead, secondRead], {
          concurrency: "unbounded",
        });

        expect(concurrentReads).toStrictEqual([firstResult, secondResult]);
      }).pipe(
        Effect.provideService(UserActor, makeUserActorFixture(user)),
        Effect.provide(harness.layer)
      )
    );
  });
});
