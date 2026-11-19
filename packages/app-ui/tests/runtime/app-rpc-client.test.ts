import { Effect, Layer } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";
import { isDesktopOutdatedAtom } from "../../src/runtime/is-desktop-outdated-atom.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_DESKTOP_VERSION: "0.1.0",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

describe(AppRpcClient, () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the desktop version and marks the app outdated when the server refuses the build", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 426 }));

    vi.stubGlobal("fetch", fetch);

    const isDesktopOutdated = await Effect.runPromise(
      Effect.gen(function* () {
        const appRpcClient = yield* AppRpcClient;
        const atomRegistry = yield* AtomRegistry.AtomRegistry;

        yield* Effect.exit(appRpcClient("v1/user-preferences/update", {}));

        return atomRegistry.get(isDesktopOutdatedAtom);
      }).pipe(
        Effect.provide(
          AppRpcClient.layer.pipe(Layer.provideMerge(AtomRegistry.layer))
        )
      )
    );

    const [input = "", init] = fetch.mock.calls[0] ?? [];

    expect(
      new Request(input, init).headers.get("recount-desktop-version")
    ).toBe("0.1.0");
    expect(isDesktopOutdated).toBe(true);
  });
});
