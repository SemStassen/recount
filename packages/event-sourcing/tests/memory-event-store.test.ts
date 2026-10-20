import { describe } from "@effect/vitest";
import { Effect, Layer, Ref } from "effect";

import * as MemoryEventStore from "../src/memory.ts";
import { eventStoreContract } from "./event-store-contract.ts";
import {
  Balances,
  balanceProjection,
  BALANCE_LIMIT,
} from "./fixtures/account.ts";

const balancesLayer = Layer.effect(
  Balances,
  Effect.gen(function* () {
    const balances = yield* Ref.make(new Map<string, number>());

    return Balances.of({
      add: (accountId, amount) =>
        Ref.get(balances).pipe(
          Effect.flatMap((current) => {
            const next = (current.get(accountId) ?? 0) + amount;

            return next > BALANCE_LIMIT
              ? Effect.die(new Error("Balance limit exceeded"))
              : Ref.set(balances, new Map(current).set(accountId, next));
          })
        ),
      get: (accountId) =>
        Effect.map(Ref.get(balances), (map) => map.get(accountId)),
    });
  })
);

describe("memory event store", () => {
  eventStoreContract(
    MemoryEventStore.layer({ projections: [balanceProjection] }).pipe(
      Layer.provideMerge(balancesLayer)
    )
  );
});
