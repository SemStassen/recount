import type { ActionCommand } from "@recount/domain/command";
import { desktopVersionHeader } from "@recount/protocol/rpc/desktop-version";
import { UserPreferencesRpcs } from "@recount/protocol/rpc/user-preferences";
import { Effect, Layer } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { RpcClient } from "effect/rpc";
import type { Rpc } from "effect/rpc";
import { describe, expect, expectTypeOf, it, vi } from "vite-plus/test";

import { protocolHttpLayer } from "../../src/runtime/app-rpc-client.ts";
import type { AppRpc } from "../../src/runtime/app-rpc-client.ts";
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

describe("the RPC protocol over HTTP", () => {
  it("sends the desktop version and marks the app outdated when the server refuses the build", async () => {
    const server = refuseOutdatedDesktop();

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
});

describe("the RPCs that atoms call", () => {
  it("leave out every RPC that carries a Workspace Command, which only command/ sends", () => {
    expectTypeOf<
      Extract<Rpc.Tag<AppRpc>, ActionCommand["_tag"] | "sync/push">
    >().toBeNever();
    expectTypeOf<"client/list">().toExtend<Rpc.Tag<AppRpc>>();
  });
});
