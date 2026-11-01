import { Effect, Layer, ManagedRuntime } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";
import { describe, expect, it } from "vite-plus/test";

import { appAtomRuntime, appMemoMap } from "../../src/runtime/atom-runtime.ts";

describe(appAtomRuntime, () => {
  it("shares one Reactivity with a runtime built in the app memo map", async () => {
    const registry = AtomRegistry.make();
    const atomRuntime = appAtomRuntime(Layer.empty);

    const managedRuntime = ManagedRuntime.make(Reactivity.layer, {
      memoMap: appMemoMap,
    });

    try {
      const fromAtom = await Effect.runPromise(
        AtomRegistry.getResult(
          registry,
          atomRuntime.atom(Reactivity.Reactivity)
        )
      );

      const fromManaged = await managedRuntime.runPromise(
        Reactivity.Reactivity
      );

      expect(fromManaged).toBe(fromAtom);
    } finally {
      await managedRuntime.dispose();
      registry.dispose();
    }
  });
});
