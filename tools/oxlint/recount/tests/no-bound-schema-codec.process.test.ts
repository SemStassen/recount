import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-bound-schema-codec", () => {
  test("rejects a Schema decoder, encoder or guard bound to a name", () => {
    const reports = reportsPerCase("no-bound-schema-codec", {
      allowed: [
        `const project = Schema.decodeSync(Project)(input);`,
        `const encoded = Schema.encodeSync(Query)(query);`,
        `const Log = Schema.Array(Schema.String);`,
        `if (Schema.is(Schema.String)(value)) {}`,
        `const Seconds = Schema.Number.pipe(Schema.decodeTo(Schema.Duration, transformation));`,
        `const Row = Schema.encodeKeys(Struct, { userId: "user_id" });`,
        `const Id = Schema.String.check(Schema.isUUID());`,
      ],
      rejected: [
        `const decodeProject = Schema.decodeUnknownOption(Project);`,
        `const encodeQuery = Schema.encodeSync(Query);`,
        `export const decodeSurface = Schema.decodeUnknownSync(Surface, { onExcessProperty: "error" });`,
        `const isText = Schema.is(Schema.String);`,
        `function run() { const decode = Schema.decodeUnknownEffect(Message); }`,
        `const decodeMessage = Schema.decode(Message);`,
        `const assertText = Schema.asserts(Schema.String);`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1, 1, 1, 1]);
  });
});
