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
          code: `class AppRpcClient extends AtomRpc.Service<AppRpcClient>()("@recount/runtime-server/AppRpcClient", {}) {}`,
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

  ruleTester.run("keys a protocol service by its version", serviceKeyRule, {
    valid: [
      {
        code: `class SessionRpcMiddleware extends RpcMiddleware.Service<SessionRpcMiddleware>()("@recount/protocol/rpc/v1/SessionRpcMiddleware", {}) {}`,
        filename: "packages/protocol/src/rpc/v1/middleware.ts",
      },
    ],
    invalid: [
      {
        code: `class SessionRpcMiddleware extends RpcMiddleware.Service<SessionRpcMiddleware>()("@recount/protocol/SessionRpcMiddleware", {}) {}`,
        errors: 1,
        filename: "packages/protocol/src/rpc/v1/middleware.ts",
      },
    ],
  });

  describe("keys a capability service by its capability", () => {
    ruleTester.run("service-key", serviceKeyRule, {
      valid: [
        {
          code: `class ClientOperations extends Context.Service<ClientOperations, ClientOperationsShape>()("@recount/domain/client/ClientOperations") {}`,
          filename: "packages/domain/src/client/client-operations.ts",
        },
      ],
      invalid: [
        {
          code: `class ClientOperations extends Context.Service<ClientOperations, ClientOperationsShape>()("@recount/domain/ClientOperations") {}`,
          errors: 1,
          filename: "packages/domain/src/client/client-operations.ts",
        },
      ],
    });
    ruleTester.run("service-key", serviceKeyRule, {
      valid: [
        {
          code: `class ImportOperations extends Context.Service<ImportOperations, ImportOperationsShape>()("@recount/runtime-server/import/ImportOperations") {}`,
          filename:
            "packages/runtime-server/src/capabilities/import/import-operations.ts",
        },
      ],
      invalid: [
        {
          code: `class ImportOperations extends Context.Service<ImportOperations, ImportOperationsShape>()("@recount/runtime-server/ImportOperations") {}`,
          errors: 1,
          filename:
            "packages/runtime-server/src/capabilities/import/import-operations.ts",
        },
      ],
    });
  });
});
