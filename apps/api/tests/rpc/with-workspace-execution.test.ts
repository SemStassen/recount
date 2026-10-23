import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import {
  Client,
  ClientOperations,
  ClientName,
  CreateClientCommand,
} from "@recount/domain/client";
import { WorkspaceActor, UserActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { ClientQueries } from "@recount/runtime-server/client";
import { Encryption } from "@recount/runtime-server/encryption";
import {
  makeUserActorFixture,
  makeUserFixture,
  makeWorkspaceFixture,
  makeWorkspaceMemberFixture,
} from "@recount/runtime-server/tests/fixtures/workspace";
import { makeRuntimeTestHarness } from "@recount/runtime-server/tests/harness/runtime";
import { Context, Effect, Layer } from "effect";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { withWorkspaceExecution } from "../../src/rpc/with-workspace-execution.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "test/RequestLabel"
) {}

const encryptionLayer = Layer.succeed(
  Encryption,
  Encryption.of({
    encrypt: () => Effect.die(new Error("Client requests must not encrypt")),
    decrypt: () => Effect.die(new Error("Client requests must not decrypt")),
  })
);

const deliveryLayer = Layer.succeed(
  Mailer,
  Mailer.of({
    sendSignInOtp: () => Effect.die(new Error("Unexpected sign-in OTP")),
    sendEmailVerificationOtp: () =>
      Effect.die(new Error("Unexpected verification OTP")),
    sendPasswordResetOtp: () =>
      Effect.die(new Error("Unexpected password reset OTP")),
    sendWorkspaceInvitation: () =>
      Effect.die(new Error("Unexpected workspace invitation")),
  })
);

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

    const firstMember = makeWorkspaceMemberFixture({
      workspace: firstWorkspace,
      user,
    });

    const secondMember = makeWorkspaceMemberFixture({
      workspace: secondWorkspace,
      user,
    });

    const harness = makeRuntimeTestHarness({
      database: pgliteDatabaseLayer,
      workspaces: [
        { workspace: firstWorkspace, members: [firstMember] },
        { workspace: secondWorkspace, members: [secondMember] },
      ],
      services: Layer.empty,
    });

    await Effect.runPromise(
      Effect.gen(function* () {
        const first = firstMember.actor;
        const second = secondMember.actor;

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
        Effect.provide(
          Layer.mergeAll(harness.layer, encryptionLayer, deliveryLayer)
        )
      )
    );
  });
});
