import { describe } from "@effect/vitest";

import { ruleTester } from "../../recount/tests/rule-tester.ts";
import { sharedWaitersRule } from "../rules/shared-waiters.ts";

describe("shared-waiters", () => {
  ruleTester.run(
    "forbids module-scoped or non-DurableObject class-field Effect waiters",
    sharedWaitersRule,
    {
      valid: [
        `import { Effect, Ref } from "effect";
        export const run = Effect.gen(function* () {
          const counter = yield* Ref.make(0);
          return counter;
        });`,
        `import { Layer, Ref } from "effect";
        export const stateLayer = Layer.effect(State, Ref.make(0));`,
        `import { DurableObject } from "cloudflare:workers";
        import { Semaphore } from "effect";
        export class Coordinator extends DurableObject {
          readonly gate = Semaphore.makeUnsafe(1);
        }`,
      ],
      invalid: [
        {
          code: `import { Ref } from "effect";
          const shared = Ref.makeUnsafe(0);`,
          errors: [{ messageId: "sharedWaiter" }],
        },
        {
          code: `import { Deferred } from "effect";
          export const gate = Deferred.make<void>();`,
          errors: [{ messageId: "sharedWaiter" }],
        },
        {
          code: `import { Layer, Ref } from "effect";
          export const stateLayer = Layer.succeed(State, Ref.makeUnsafe(0));`,
          errors: [{ messageId: "sharedWaiter" }],
        },
        {
          code: `import * as Semaphore from "effect/Semaphore";
          class WorkerState {
            readonly lock = Semaphore.makeUnsafe(1);
          }`,
          errors: [{ messageId: "sharedWaiter" }],
        },
      ],
    }
  );
});
