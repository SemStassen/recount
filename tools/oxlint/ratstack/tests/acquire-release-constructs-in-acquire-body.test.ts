import { describe } from "@effect/vitest";

import { ruleTester } from "../../recount/tests/rule-tester.ts";
import { acquireReleaseConstructsInAcquireBodyRule } from "../rules/acquire-release-constructs-in-acquire-body.ts";

describe("acquire-release-constructs-in-acquire-body", () => {
  ruleTester.run(
    "constructs acquired resources inside acquireRelease",
    acquireReleaseConstructsInAcquireBodyRule,
    {
      valid: [
        `import { Effect } from "effect";
        Effect.acquireRelease(Effect.sync(() => new Pool()), (pool) => Effect.promise(() => pool.end()));`,
        `import * as Effect from "effect/Effect";
        Effect.acquireRelease(Effect.tryPromise(() => connect()), (conn) => Effect.promise(() => conn.close()));`,
        `import { Effect } from "effect";
        Effect.acquireRelease(Effect.sync(() => { const pool = new Pool(); return pool; }), (pool) => Effect.sync(() => pool.close()));`,
        `import { Effect } from "effect";
        Effect.acquireRelease(Effect.sync(() => { const { platform } = process; Object.defineProperty(process, "platform", { value: "darwin" }); return platform; }), (platform) => Effect.sync(() => { Object.defineProperty(process, "platform", { value: platform }); }));`,
      ],
      invalid: [
        {
          code: `import { Effect } from "effect";
          const pool = new Pool();
          Effect.acquireRelease(Effect.succeed(pool), (handle) => Effect.promise(() => handle.end()));`,
          errors: [{ messageId: "eagerAcquire" }],
        },
        {
          code: `import { Effect } from "effect";
          const pool = new Pool();
          Effect.acquireRelease(Effect.sync(() => pool), (handle) => Effect.promise(() => handle.end()));`,
          errors: [{ messageId: "eagerAcquire" }],
        },
        {
          code: `import * as Effect from "effect/Effect";
          function wrap(handle: Pool) {
            return Effect.acquireRelease(Effect.sync(() => { return handle; }), (item) => Effect.sync(() => item.close()));
          }`,
          errors: [{ messageId: "eagerAcquire" }],
        },
      ],
    }
  );
});
