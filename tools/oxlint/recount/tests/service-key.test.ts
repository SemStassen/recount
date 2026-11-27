import { describe } from "@effect/vitest";

import { serviceKeyRule } from "../rules/service-key.ts";
import { ruleTester } from "./rule-tester.ts";

describe("service-key", () => {
  ruleTester.run(
    "keys a service by its package and class name",
    serviceKeyRule,
    {
      valid: [
        {
          code: `class Mailer extends Context.Service<Mailer, MailerShape>()("@recount/runtime-server/Mailer") {}`,
          filename: "packages/runtime-server/src/mail/mailer.ts",
        },
        {
          code: `class ClientNotFoundError extends Schema.TaggedErrorClass<ClientNotFoundError>()("ClientNotFoundError", {}) {}`,
          filename: "packages/runtime-server/src/mail/mailer.ts",
        },
      ],
      invalid: [
        {
          code: `class Mailer extends Context.Service<Mailer, MailerShape>()("Mailer") {}`,
          errors: 1,
          filename: "packages/runtime-server/src/mail/mailer.ts",
        },
        {
          code: `class Mailer extends Context.Service<Mailer, MailerShape>()("@recount/domain/Mailer") {}`,
          errors: 1,
          filename: "packages/runtime-server/src/mail/mailer.ts",
        },
        {
          code: `class Mailer extends Context.Service<Mailer, MailerShape>()("@recount/runtime-server/Mail") {}`,
          errors: 1,
          filename: "packages/runtime-server/src/mail/mailer.ts",
        },
      ],
    }
  );

  describe("keys a capability service by its capability", () => {
    ruleTester.run("service-key", serviceKeyRule, {
      valid: [
        {
          code: `class ClientSyncOperations extends Context.Service<ClientSyncOperations, ClientSyncOperationsShape>()("@recount/domain/client/ClientSyncOperations") {}`,
          filename: "packages/domain/src/client/client-sync-operations.ts",
        },
      ],
      invalid: [
        {
          code: `class ClientSyncOperations extends Context.Service<ClientSyncOperations, ClientSyncOperationsShape>()("@recount/domain/ClientSyncOperations") {}`,
          errors: 1,
          filename: "packages/domain/src/client/client-sync-operations.ts",
        },
      ],
    });
    ruleTester.run("service-key", serviceKeyRule, {
      valid: [
        {
          code: `class ImportActionOperations extends Context.Service<ImportActionOperations, ImportActionOperationsShape>()("@recount/runtime-server/import/ImportActionOperations") {}`,
          filename:
            "packages/runtime-server/src/capabilities/import/import-action-operations.ts",
        },
      ],
      invalid: [
        {
          code: `class ImportActionOperations extends Context.Service<ImportActionOperations, ImportActionOperationsShape>()("@recount/runtime-server/ImportActionOperations") {}`,
          errors: 1,
          filename:
            "packages/runtime-server/src/capabilities/import/import-action-operations.ts",
        },
      ],
    });
  });
});
