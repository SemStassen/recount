import { describe } from "@effect/vitest";

import { identifierCaseRule } from "../rules/identifier-case.ts";
import { ruleTester } from "./rule-tester.ts";

describe("identifier-case", () => {
  ruleTester.run(
    "uses PascalCase for schemas, camelCase for constants and words for acronyms",
    identifierCaseRule,
    {
      valid: [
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
        `const maybeRow = Option.fromNullishOr(row);`,
      ],
      invalid: [
        { code: `const RETENTION_MILLIS = 1_000;`, errors: 1 },
        { code: `const ITEMS = [];`, errors: 1 },
        {
          code: `const createProjectSchema = Schema.Struct({ name: Schema.String });`,
          errors: 1,
        },
        { code: `const instant = Schema.Finite;`, errors: 1 },
        { code: `const key = Schema.String.check(isKey);`, errors: 1 },
        { code: `function generateUUID() {}`, errors: 1 },
        { code: `type HTTPHeaders = {};`, errors: 1 },
        {
          code: `function* load() { const nullableRow = yield* findRow(); }`,
          errors: 1,
        },
        { code: `const timer = (optTimer) => optTimer;`, errors: 1 },
        { code: `function load(optionUser = Option.none()) {}`, errors: 1 },
      ],
    }
  );
});
