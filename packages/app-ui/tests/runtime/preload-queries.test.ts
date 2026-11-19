import { Cause } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";
import { describe, expect, it } from "vite-plus/test";

import { appAtomRegistry } from "../../src/atoms/app-atom-registry.ts";
import { preloadQueries } from "../../src/runtime/preload-queries.ts";

describe(preloadQueries, () => {
  it("resolves at once with a cached value that is revalidating", async () => {
    const query = Atom.make(AsyncResult.success(1, { waiting: true }));

    await expect(preloadQueries(query)).resolves.toBeUndefined();
  });

  it("resolves when a query fails", async () => {
    const failed = Atom.make(
      AsyncResult.failure(Cause.fail({ _tag: "Offline" as const }))
    );

    const loaded = Atom.make(AsyncResult.success(1));

    await expect(preloadQueries(failed, loaded)).resolves.toBeUndefined();
  });

  it("waits for the first value of a query without one", async () => {
    const query = Atom.make<AsyncResult.AsyncResult<number>>(
      AsyncResult.initial(true)
    ).pipe(Atom.keepAlive);

    const preload = preloadQueries(query);

    await expect(
      Promise.race([preload, Promise.resolve("waiting")])
    ).resolves.toBe("waiting");

    appAtomRegistry.set(query, AsyncResult.success(1));

    await expect(preload).resolves.toBeUndefined();
  });
});
