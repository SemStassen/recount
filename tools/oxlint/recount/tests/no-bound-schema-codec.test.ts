import { describe } from "@effect/vitest";

import { noBoundSchemaCodecRule } from "../rules/no-bound-schema-codec.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-bound-schema-codec", () => {
  describe("rejects a Schema decoder, encoder or guard bound to a name", () => {
    ruleTester.run("no-bound-schema-codec", noBoundSchemaCodecRule, {
      valid: [
        `const project = Schema.decodeSync(Project)(input);`,
        `const encoded = Schema.encodeSync(Query)(query);`,
        `const Log = Schema.Array(Schema.String);`,
        `if (Schema.is(Schema.String)(value)) {}`,
        `const Seconds = Schema.Number.pipe(Schema.decodeTo(Schema.Duration, transformation));`,
        `const Row = Schema.encodeKeys(Struct, { userId: "user_id" });`,
        `const Id = Schema.String.check(Schema.isUUID());`,
      ],
      invalid: [
        {
          code: `const decodeProject = Schema.decodeUnknownOption(Project);`,
          errors: 1,
        },
        { code: `const encodeQuery = Schema.encodeSync(Query);`, errors: 1 },
        {
          code: `export const decodeSurface = Schema.decodeUnknownSync(Surface, { onExcessProperty: "error" });`,
          errors: 1,
        },
        { code: `const isText = Schema.is(Schema.String);`, errors: 1 },
        {
          code: `function run() { const decode = Schema.decodeUnknownEffect(Message); }`,
          errors: 1,
        },
        { code: `const decodeMessage = Schema.decode(Message);`, errors: 1 },
        {
          code: `const assertText = Schema.asserts(Schema.String);`,
          errors: 1,
        },
      ],
    });
  });
});
