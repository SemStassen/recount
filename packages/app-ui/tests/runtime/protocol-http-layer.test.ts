import * as SemVersion from "@recount/kernel/sem-version";
import {
  desktopVersionHeader,
  outdatedDesktopStatus,
} from "@recount/protocol/rpc/desktop-version";
import { IdentityRpcs } from "@recount/protocol/rpc/identity";
import { Effect, Exit, Layer, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { RpcClient, RpcClientError } from "effect/rpc";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  isRetryableRpcClientError,
  rpcClientStatus,
} from "../../src/lib/rpc-client-error.ts";
import { isDesktopOutdatedAtom } from "../../src/runtime/is-desktop-outdated-atom.ts";
import { protocolHttpLayer } from "../../src/runtime/protocol-http-layer.ts";
import { answerEveryRequest } from "../harness/rpc-client.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_DESKTOP_VERSION: SemVersion.make({ major: 0, minor: 1, patch: 0 }),
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const gatewayPage = "<html><body><h1>Bad Gateway</h1></body></html>";

const updatePreferencesFailure = Effect.fnUntraced(function* (
  server: ReturnType<typeof answerEveryRequest>
) {
  const exit = yield* RpcClient.make(IdentityRpcs).pipe(
    Effect.flatMap((client) =>
      client["identity/update-user-preferences"]({ patch: {} })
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
        const client = yield* RpcClient.make(IdentityRpcs);
        const atomRegistry = yield* AtomRegistry.AtomRegistry;

        yield* Effect.exit(
          client["identity/update-user-preferences"]({ patch: {} })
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
