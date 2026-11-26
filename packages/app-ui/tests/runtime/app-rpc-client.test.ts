import type { ActionCommand } from "@recount/domain/command";
import {
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/desktop-version";
import { UserPreferencesRpcs } from "@recount/protocol/rpc/user-preferences";
import { Effect, Exit, Layer, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { RpcClient, RpcClientError } from "effect/rpc";
import type { Rpc } from "effect/rpc";
import { describe, expect, expectTypeOf, it, vi } from "vite-plus/test";

import {
  isRetryableRpcClientError,
  rpcClientStatus,
} from "../../src/lib/is-transport-failure.ts";
import { protocolHttpLayer } from "../../src/runtime/app-rpc-client.ts";
import type { AppRpc } from "../../src/runtime/app-rpc-client.ts";
import { isDesktopOutdatedAtom } from "../../src/runtime/is-desktop-outdated-atom.ts";
import { answerEveryRequest } from "../harness/app-rpc-client.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_DESKTOP_VERSION: "0.1.0",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const gatewayPage = "<html><body><h1>Bad Gateway</h1></body></html>";

const updatePreferencesFailure = Effect.fnUntraced(function* (
  server: ReturnType<typeof answerEveryRequest>
) {
  const exit = yield* RpcClient.make(UserPreferencesRpcs).pipe(
    Effect.flatMap((client) =>
      client["identity/UpdateUserPreferences"]({ patch: {} })
    ),
    Effect.scoped,
    Effect.provide(
      protocolHttpLayer.pipe(
        Layer.provide(server.layer),
        Layer.provide(AtomRegistry.layer)
      )
    ),
    Effect.exit
  );

  return Exit.findErrorOption(exit).pipe(
    Option.filter(Schema.is(RpcClientError.RpcClientError))
  );
});

describe("the RPC protocol over HTTP", () => {
  it("sends the desktop version and marks the app outdated when the server refuses the build", async () => {
    const server = answerEveryRequest(outdatedDesktopStatus);

    const isDesktopOutdated = await Effect.runPromise(
      Effect.gen(function* () {
        const client = yield* RpcClient.make(UserPreferencesRpcs);
        const atomRegistry = yield* AtomRegistry.AtomRegistry;

        yield* Effect.exit(
          client["identity/UpdateUserPreferences"]({ patch: {} })
        );

        return atomRegistry.get(isDesktopOutdatedAtom);
      }).pipe(
        Effect.scoped,
        Effect.provide(
          protocolHttpLayer.pipe(
            Layer.provide(server.layer),
            Layer.provideMerge(AtomRegistry.layer)
          )
        )
      )
    );

    expect(
      server.requests.map((request) =>
        request.headers.get(desktopVersionHeader)
      )
    ).toStrictEqual(["0.1.0"]);
    expect(isDesktopOutdated).toBe(true);
  });

  it.each([502, 503, 504])(
    "fails a %i with a gateway page as a retryable failure with its status",
    async (status) => {
      const failure = await Effect.runPromise(
        updatePreferencesFailure(answerEveryRequest(status, gatewayPage))
      );

      expect(Option.map(failure, rpcClientStatus)).toStrictEqual(
        Option.some(status)
      );
      expect(Option.map(failure, isRetryableRpcClientError)).toStrictEqual(
        Option.some(true)
      );
    }
  );

  it("fails a 4xx as a failure that is not retried", async () => {
    const failure = await Effect.runPromise(
      updatePreferencesFailure(answerEveryRequest(404, gatewayPage))
    );

    expect(Option.map(failure, isRetryableRpcClientError)).toStrictEqual(
      Option.some(false)
    );
  });
});

describe("the RPCs that atoms call", () => {
  it("leave out every RPC that carries a Workspace Command, which only command/ sends", () => {
    expectTypeOf<
      Extract<Rpc.Tag<AppRpc>, ActionCommand["_tag"] | "sync/push">
    >().toBeNever();
    expectTypeOf<"client/list">().toExtend<Rpc.Tag<AppRpc>>();
  });
});
