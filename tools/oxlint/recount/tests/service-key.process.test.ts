import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("service-key", () => {
  test("keys a service by its package and class name", () => {
    const reports = reportsPerCase(
      "service-key",
      {
        allowed: [
          `class Mailer extends Context.Service<Mailer, MailerShape>()("@recount/runtime-server/Mailer") {}`,
          `class AppRpcClient extends AtomRpc.Service<AppRpcClient>()("@recount/runtime-server/AppRpcClient", {}) {}`,
          `class ClientNotFoundError extends Schema.TaggedErrorClass<ClientNotFoundError>()("ClientNotFoundError", {}) {}`,
        ],
        rejected: [
          `class Mailer extends Context.Service<Mailer, MailerShape>()("Mailer") {}`,
          `class Mailer extends Context.Service<Mailer, MailerShape>()("@recount/domain/Mailer") {}`,
          `class Mailer extends Context.Service<Mailer, MailerShape>()("@recount/runtime-server/Mail") {}`,
        ],
      },
      "packages/runtime-server/src/mail/mailer.ts"
    );

    expect(reports.allowed).toStrictEqual([0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1]);
  });

  test("keys a protocol service by its version", () => {
    const reports = reportsPerCase(
      "service-key",
      {
        allowed: [
          `class SessionRpcMiddleware extends RpcMiddleware.Service<SessionRpcMiddleware>()("@recount/protocol/rpc/v1/SessionRpcMiddleware", {}) {}`,
        ],
        rejected: [
          `class SessionRpcMiddleware extends RpcMiddleware.Service<SessionRpcMiddleware>()("@recount/protocol/SessionRpcMiddleware", {}) {}`,
        ],
      },
      "packages/protocol/src/rpc/v1/middleware.ts"
    );

    expect(reports.allowed).toStrictEqual([0]);
    expect(reports.rejected).toStrictEqual([1]);
  });

  test("keys a capability service by its capability", () => {
    const domain = reportsPerCase(
      "service-key",
      {
        allowed: [
          `class ClientOperations extends Context.Service<ClientOperations, ClientOperationsShape>()("@recount/domain/client/ClientOperations") {}`,
        ],
        rejected: [
          `class ClientOperations extends Context.Service<ClientOperations, ClientOperationsShape>()("@recount/domain/ClientOperations") {}`,
        ],
      },
      "packages/domain/src/client/client-operations.ts"
    );

    const runtimeServer = reportsPerCase(
      "service-key",
      {
        allowed: [
          `class ImportLock extends Context.Service<ImportLock, ImportLockShape>()("@recount/runtime-server/integrations/ImportLock") {}`,
        ],
        rejected: [
          `class ImportLock extends Context.Service<ImportLock, ImportLockShape>()("@recount/runtime-server/ImportLock") {}`,
        ],
      },
      "packages/runtime-server/src/capabilities/integrations/import-lock.ts"
    );

    expect([domain.allowed, runtimeServer.allowed]).toStrictEqual([[0], [0]]);
    expect([domain.rejected, runtimeServer.rejected]).toStrictEqual([[1], [1]]);
  });
});
