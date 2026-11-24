import { desktopVersionHeader } from "@recount/protocol/rpc/desktop-version";
import { Effect, Layer } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect, it, vi } from "vite-plus/test";

import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";
import { isDesktopOutdatedAtom } from "../../src/runtime/is-desktop-outdated-atom.ts";
import { refuseOutdatedDesktop } from "../harness/app-rpc-client.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_DESKTOP_VERSION: "0.1.0",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

describe(AppRpcClient, () => {
  it("sends the desktop version and marks the app outdated when the server refuses the build", async () => {
    const server = refuseOutdatedDesktop();

    const isDesktopOutdated = await Effect.runPromise(
      Effect.gen(function* () {
        const appRpcClient = yield* AppRpcClient;
        const atomRegistry = yield* AtomRegistry.AtomRegistry;

        yield* Effect.exit(
          appRpcClient("identity/UpdateUserPreferences", {
            patch: {},
          })
        );

        return atomRegistry.get(isDesktopOutdatedAtom);
      }).pipe(
        Effect.provide(
          AppRpcClient.layer.pipe(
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
});
