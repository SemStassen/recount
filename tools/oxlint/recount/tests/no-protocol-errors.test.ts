import { describe } from "@effect/vitest";

import { noProtocolErrorsRule } from "../rules/no-protocol-errors.ts";
import { ruleTester } from "./rule-tester.ts";

describe("protocol errors", () => {
  ruleTester.run(
    "refuses error classes and error schemas in protocol source",
    noProtocolErrorsRule,
    {
      valid: [
        {
          code: `export class GoodError extends Schema.TaggedError<GoodError>()("project/GoodError", {}) {}`,
          filename: "packages/domain/src/project/project-errors.ts",
        },
        {
          code: `export class GoodError extends Schema.TaggedError<GoodError>()("project/GoodError", {}) {}`,
          filename: "packages/protocol/tests/wire-contract.test.ts",
        },
        {
          code: `export class ProjectView extends Schema.Class<ProjectView>("ProjectView")({}) {}`,
          filename: "packages/protocol/src/rpc/project.ts",
        },
      ],
      invalid: [
        {
          code: `export class BadError extends Schema.TaggedError<BadError>()("rpc/BadError", {}) {}`,
          errors: 1,
          filename: "packages/protocol/src/rpc/project.ts",
        },
        {
          code: `export class BadError extends Schema.TaggedErrorClass<BadError>()("rpc/BadError", {}) {}`,
          errors: 1,
          filename: "packages/protocol/src/rpc/project.ts",
        },
        {
          code: `import { TaggedError as makeErr } from "effect/Schema"; export class BadError extends makeErr<BadError>()("rpc/BadError", {}) {}`,
          errors: 1,
          filename: "packages/protocol/src/rpc/project.ts",
        },
        {
          code: `export const BadError = Schema.TaggedStruct("rpc/BadError", {});`,
          errors: 1,
          filename: "packages/protocol/src/rpc/project.ts",
        },
        {
          code: `export class BadDataError extends Data.TaggedError("rpc/BadDataError")<{}> {}`,
          errors: 1,
          filename: "packages/protocol/src/rpc/project.ts",
        },
        {
          code: `export const BadError = class extends Schema.TaggedError<unknown>()("rpc/BadError", {}) {};`,
          errors: 1,
          filename: "packages/protocol/src/rpc/project.ts",
        },
      ],
    }
  );
});
