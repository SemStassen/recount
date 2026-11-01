import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("identifier-case", () => {
  test("uses PascalCase for schemas, camelCase for constants and words for acronyms", () => {
    const reports = reportsPerCase("identifier-case", {
      allowed: [
        `const retention = Duration.days(14);`,
        `const Project = Schema.Struct({ name: Schema.String });`,
        `const Instant = Schema.Finite;`,
        `const EmailAddress = Schema.Trim.check(isEmail).pipe(Schema.brand("EmailAddress"));`,
        `const decodeProject = Schema.decodeSync(Project);`,
        `const UuidV7 = Schema.String.check(Schema.isUUID(7));`,
        `const x = 1;`,
        `function generateUuid() {}`,
        `interface HttpRequestShape {}`,
        `const optionalField = Schema.optionalKey(Schema.String);`,
      ],
      rejected: [
        `const RETENTION_MILLIS = 1_000;`,
        `const ITEMS = [];`,
        `const createProjectSchema = Schema.Struct({ name: Schema.String });`,
        `const instant = Schema.Finite;`,
        `const key = Schema.String.check(isKey);`,
        `function generateUUID() {}`,
        `type HTTPHeaders = {};`,
        `const maybeRow = yield* findRow();`,
        `const timer = (maybeTimer) => maybeTimer;`,
        `function load(optionUser = Option.none()) {}`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  });
});
