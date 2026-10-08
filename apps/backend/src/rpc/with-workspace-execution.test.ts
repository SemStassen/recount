import { WorkspaceActor } from "@recount/kernel";
import {
  Client,
  ClientOperations,
  ClientName,
  CreateClientCommand,
} from "@recount/modules/client";
import { Encryption } from "@recount/runtime-server/encryption";
import { ClientQueries } from "@recount/runtime-server/modules/client";
import { makeWorkspaceFixture } from "@recount/runtime-server/tests/fixtures/workspace";
import { workspaceTestLayer } from "@recount/runtime-server/tests/harness/workspace";
import { Context, Effect, Layer } from "effect";
import { assert, describe, expectTypeOf, it } from "vite-plus/test";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "test/RequestLabel"
) {}

const encryptionLayer = Layer.succeed(
  Encryption,
  Encryption.of({
    encrypt: () => Effect.die("Client requests must not encrypt"),
    decrypt: () => Effect.die("Client requests must not decrypt"),
  })
);

const createClient = withWorkspaceExecution(
  Effect.fn("test.createClient")(function* (name: string) {
    const clients = yield* ClientOperations;

    const command = yield* CreateClientCommand.makeEffect({
      name: ClientName.make(name),
    });

    return yield* clients.create(Client.make(command));
  })
);

const listClients = withWorkspaceExecution(
  Effect.fn("test.listClients")(function* (prefix: string) {
    const queries = yield* ClientQueries;

    const label = yield* RequestLabel;

    return { label: `${prefix}${label}`, clients: yield* queries.list };
  })
);

describe(withWorkspaceExecution, () => {
  it("binds reused handlers to each request's actor and preserves extra dependencies", async () => {
    const firstWorkspace = makeWorkspaceFixture({ name: "First" });
    const secondWorkspace = makeWorkspaceFixture({ name: "Second" });

    await Effect.runPromise(
      Effect.gen(function* () {
        const first = firstWorkspace.actor;
        const second = secondWorkspace.actor;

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

        assert.deepStrictEqual(yield* firstRead, firstResult);
        assert.deepStrictEqual(yield* secondRead, secondResult);
        assert.deepStrictEqual(yield* firstRead, firstResult);

        const concurrentReads = yield* Effect.all([firstRead, secondRead], {
          concurrency: "unbounded",
        });

        assert.deepStrictEqual(concurrentReads, [firstResult, secondResult]);
      }).pipe(
        Effect.provide(
          Layer.merge(
            workspaceTestLayer(firstWorkspace, secondWorkspace),
            encryptionLayer
          )
        )
      )
    );
  });
});
