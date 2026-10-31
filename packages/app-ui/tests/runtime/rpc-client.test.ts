import { Effect, Exit } from "effect";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { sharedFailureMessage } from "../../src/lib/failure-message.ts";
import { AppRpcClient } from "../../src/runtime/rpc-client.ts";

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

  it("sends the desktop version and explains a refusal of an outdated build", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 426 }));

    vi.stubGlobal("fetch", fetch);

    const exit = await Effect.runPromiseExit(
      Effect.gen(function* () {
        const appRpcClient = yield* AppRpcClient;

        return yield* appRpcClient("v1/user-preferences/update", {});
      }).pipe(Effect.provide(AppRpcClient.layer))
    );

    const [input = "", init] = fetch.mock.calls[0] ?? [];

    expect(
      new Request(input, init).headers.get("x-recount-desktop-version")
    ).toBe("0.1.0");
    expect(Exit.isFailure(exit) && sharedFailureMessage(exit.cause)).toBe(
      "This version of Recount is out of date. Restart it to update."
    );
  });
});
