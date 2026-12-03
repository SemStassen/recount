import { Effect, Exit } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { toUserRun } from "../../src/runtime/to-user-run.ts";
import type { RunRouter } from "../../src/runtime/to-user-run.ts";
import type { UserUiServices } from "../../src/runtime/ui-services.ts";
import { ToastedFailure } from "../../src/runtime/with-exit-toast.ts";
import { makeActionTestLayer } from "../harness/action.ts";

const fakeRouter: RunRouter = {
  navigate: async () => {
    await Promise.resolve();
  },
  matchRoute: () => false,
};

async function runEffectTest<A>(
  effect: Effect.Effect<A, ToastedFailure, UserUiServices>
) {
  const { actionTestLayer, toasts, reported } = makeActionTestLayer();

  const exit = await Effect.runPromiseExit(
    toUserRun(effect, fakeRouter).pipe(Effect.provide(actionTestLayer))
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
