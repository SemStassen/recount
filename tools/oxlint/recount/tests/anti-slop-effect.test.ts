import { describe } from "@effect/vitest";

import { noManualTaggedTypeRule } from "../../anti-slop/effect/rules/no-manual-tagged-type.ts";
import { preferTaggedErrorHandlingRule } from "../../anti-slop/effect/rules/prefer-tagged-error-handling.ts";
import { requireCauseWhenNarrowingRule } from "../../anti-slop/effect/rules/require-cause-when-narrowing.ts";
import { requireOperationSpanRule } from "../../anti-slop/effect/rules/require-operation-span.ts";
import { ruleTester } from "./rule-tester.ts";

describe("anti-slop-effect", () => {
  ruleTester.run("no-manual-tagged-type", noManualTaggedTypeRule, {
    valid: [
      `export type ProjectError = typeof ProjectNotFoundError.Type;`,
      `export interface ProjectShape { readonly id: string }`,
    ],
    invalid: [
      {
        code: `export interface ManualError { readonly _tag: "ManualError" }`,
        errors: [{ messageId: "manualTaggedType" }],
      },
      {
        code: `export type ManualVariant = { readonly "_tag": "Ready" };`,
        errors: [{ messageId: "manualTaggedType" }],
      },
    ],
  });

  ruleTester.run(
    "prefer-tagged-error-handling",
    preferTaggedErrorHandlingRule,
    {
      valid: [
        `const isNotFound = Predicate.isTagged("NotFound");`,
        `if (Predicate.isTagged(result, "Ready")) { useReady(result); }`,
        `Effect.catchTag("NotFound", () => recover);`,
        `Effect.catchTag("Wrapper", (error) => Predicate.isTagged(error.reason, "Timeout") ? retry : fail);`,
      ],
      invalid: [
        {
          code: `Effect.catch((error) => Predicate.isTagged(error, "NotFound") ? recover : Effect.fail(error));`,
          errors: [{ messageId: "taggedError" }],
        },
        {
          code: `Effect.catchAll(function (error) { return Predicate.isTagged("NotFound")(error) ? recover : fail; });`,
          errors: [{ messageId: "taggedError" }],
        },
        {
          code: `Effect.catch((error) => Predicate.isTagged(error.reason, "Timeout") ? retry : fail);`,
          errors: [{ messageId: "taggedReason" }],
        },
      ],
    }
  );

  ruleTester.run(
    "require-cause-when-narrowing",
    requireCauseWhenNarrowingRule,
    {
      valid: [
        `import { Effect } from "effect";
        const mapped = decode(text).pipe(Effect.mapError((cause) => new DecodeError({ cause })));`,
        `import { Effect } from "effect";
        const logged = decode(text).pipe(Effect.tapError(Effect.logError), Effect.mapError(() => new DecodeError()));`,
        `import { Effect } from "effect";
        const caught = load.pipe(Effect.catchTag("NotFound", () => Effect.fail(new MissingError())));`,
      ],
      invalid: [
        {
          code: `import { Effect } from "effect";
          const dropped = decode(text).pipe(Effect.mapError(() => new DecodeError()));`,
          errors: [{ messageId: "missingCause" }],
        },
        {
          code: `import * as Effect from "effect/Effect";
          const dropped = read.pipe(Effect.catchAll(() => Effect.fail(new UnavailableError())));`,
          errors: [{ messageId: "missingCause" }],
        },
      ],
    }
  );

  ruleTester.run("require-operation-span", requireOperationSpanRule, {
    valid: [
      `import { Context, Effect, Layer } from "effect";
      export class Widgets extends Context.Service<Widgets, WidgetsShape>()("@app/Widgets", {
        make: Effect.gen(function* () {
          const get = Effect.fn("Widgets.get")(function* (id: string) {
            return yield* Effect.succeed(id);
          });
          return { get };
        }),
      }) {
        static readonly layer = Layer.effect(Widgets, Widgets.make);
      }`,
      {
        filename: "widgets.test.ts",
        code: `import { Context, Effect } from "effect";
        export class Fake extends Context.Service<Fake, FakeShape>()("@test/Fake", {
          make: Effect.gen(function* () {
            return { get: () => Effect.void };
          }),
        }) {}`,
      },
    ],
    invalid: [
      {
        code: `import { Context, Effect } from "effect";
        export class Widgets extends Context.Service<Widgets, WidgetsShape>()("@app/Widgets", {
          make: Effect.gen(function* () {
            return {
              find: (id: string) => Effect.gen(function* () { return yield* Effect.succeed(id); }),
              untraced: Effect.fnUntraced(function* () {}),
            };
          }),
        }) {}`,
        errors: [{ messageId: "missingSpan" }, { messageId: "missingSpan" }],
      },
    ],
  });
});
