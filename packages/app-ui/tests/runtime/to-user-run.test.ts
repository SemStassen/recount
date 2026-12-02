import { Effect, ErrorReporter, Exit, Layer } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";
import { describe, expect, it, vi } from "vite-plus/test";

import { CommandClient } from "../../src/command/command-client.ts";
import { CommandOutbox } from "../../src/command/command-outbox.ts";
import type { ToastContent } from "../../src/lib/make-exit-toast.ts";
import { Analytics } from "../../src/runtime/analytics.ts";
import { AuthClient } from "../../src/runtime/auth-client.ts";
import { toUserRun } from "../../src/runtime/to-user-run.ts";
import type { RunRouter } from "../../src/runtime/to-user-run.ts";
import { Toaster } from "../../src/runtime/ui-services.ts";
import type { UserUiServices } from "../../src/runtime/ui-services.ts";
import { ToastedFailure } from "../../src/runtime/with-exit-toast.ts";
import {
  fakeAtomRpcClient,
  fakeCommandRpcClient,
} from "../harness/rpc-client.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const fakeRouter: RunRouter = {
  navigate: async () => {
    await Promise.resolve();
  },
  matchRoute: () => false,
};

async function runEffectTest<A>(
  effect: Effect.Effect<A, ToastedFailure, UserUiServices>
) {
  const toasts: Array<ToastContent> = [];
  const reported: Array<unknown> = [];
  const atomRpcClient = fakeAtomRpcClient({});
  const commandRpcClient = fakeCommandRpcClient({});

  const commandLayer = CommandClient.layer.pipe(
    Layer.provide(CommandOutbox.layer),
    Layer.provide(commandRpcClient.layer)
  );

  const testLayer = Layer.mergeAll(
    commandLayer,
    AuthClient.layer,
    Analytics.noopLayer,
    Layer.succeed(Toaster, {
      add: (toast) =>
        Effect.sync(() => {
          toasts.push(toast);
        }),
    })
  ).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        atomRpcClient.layer,
        Reactivity.layer,
        AtomRegistry.layer,
        ErrorReporter.layer([
          ErrorReporter.make(({ error }) => {
            reported.push(error);
          }),
        ])
      )
    )
  );

  const exit = await Effect.runPromiseExit(
    toUserRun(effect, fakeRouter).pipe(Effect.provide(testLayer))
  );

  return { exit, toasts, reported };
}

describe(toUserRun, () => {
  it("stays silent on ToastedFailure", async () => {
    const { exit, toasts, reported } = await runEffectTest(
      Effect.fail(new ToastedFailure())
    );

    expect(Exit.isFailure(exit)).toBe(true);
    expect(toasts).toStrictEqual([]);
    expect(reported).toStrictEqual([]);
  });

  it("toasts and reports a defect", async () => {
    const defect = new Error("Unexpected boom");

    const { exit, toasts, reported } = await runEffectTest(Effect.die(defect));

    expect(Exit.isFailure(exit)).toBe(true);
    expect(toasts).toStrictEqual([
      {
        type: "error",
        title: "Something went wrong. Try again.",
      },
    ]);
    expect(reported).toMatchObject([{ message: "Unexpected boom" }]);
  });

  it("stays silent on interruption", async () => {
    const { exit, toasts, reported } = await runEffectTest(Effect.interrupt);

    expect(Exit.isFailure(exit)).toBe(true);
    expect(toasts).toStrictEqual([]);
    expect(reported).toStrictEqual([]);
  });
});
