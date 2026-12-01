import { describe } from "@effect/vitest";

import { serviceConventionsRule } from "../rules/service-conventions.ts";
import { ruleTester } from "./rule-tester.ts";

describe("service-conventions", () => {
  ruleTester.run(
    "keys a service by its package, capability, and class name",
    serviceConventionsRule,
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
        {
          code: `class ClientSyncOperations extends Context.Service<ClientSyncOperations, ClientSyncOperationsShape>()("@recount/domain/client/ClientSyncOperations") {}`,
          filename: "packages/domain/src/client/client-sync-operations.ts",
        },
        {
          code: `class ImportServerOnlyOperations extends Context.Service<ImportServerOnlyOperations, ImportServerOnlyOperationsShape>()("@recount/runtime-server/import/ImportServerOnlyOperations") {}`,
          filename:
            "packages/runtime-server/src/capabilities/import/import-server-only-operations.ts",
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
        {
          code: `class ClientSyncOperations extends Context.Service<ClientSyncOperations, ClientSyncOperationsShape>()("@recount/domain/ClientSyncOperations") {}`,
          errors: 1,
          filename: "packages/domain/src/client/client-sync-operations.ts",
        },
        {
          code: `class ImportServerOnlyOperations extends Context.Service<ImportServerOnlyOperations, ImportServerOnlyOperationsShape>()("@recount/runtime-server/ImportServerOnlyOperations") {}`,
          errors: 1,
          filename:
            "packages/runtime-server/src/capabilities/import/import-server-only-operations.ts",
        },
      ],
    }
  );

  ruleTester.run(
    "rejects service shapes written inline",
    serviceConventionsRule,
    {
      valid: [
        `interface StoreShape { readonly get: Effect.Effect<number>; }\nexport class Store extends Context.Service<Store, StoreShape>()("Store") {}`,
        `export class PgPool extends Context.Service<PgPool, Pool>()("PgPool") {}`,
      ],
      invalid: [
        {
          code: `export class Store extends Context.Service<Store, { readonly get: Effect.Effect<number> }>()("Store") {}`,
          errors: 1,
        },
      ],
    }
  );

  ruleTester.run(
    "rejects a service layer that returns anything but Service.of",
    serviceConventionsRule,
    {
      valid: [
        `Layer.effect(Store, Effect.gen(function* () {\n  return Store.of({ get: (id) => read(id) });\n}));`,
        `Layer.effect(Store, Effect.gen(function* () {\n  const read = (id) => Effect.gen(function* () { return { id }; });\n  return Store.of({ get: read });\n}).pipe(Effect.orDie));`,
        `Layer.effect(Store, Store.make);`,
      ],
      invalid: [
        {
          code: `Layer.effect(Store, Effect.gen(function* () {\n  return { get: (id) => read(id) };\n}));`,
          errors: 1,
        },
        {
          code: `Layer.effect(Store, Effect.gen(function* () {\n  return { get } satisfies StoreShape;\n}).pipe(Effect.orDie));`,
          errors: 1,
        },
      ],
    }
  );

  ruleTester.run(
    "rejects a service's layer declared beside its class",
    serviceConventionsRule,
    {
      valid: [
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {\n  static readonly layer = Layer.effect(Store, make);\n}`,
        `import { Store } from "./store.ts";\nexport const storePgLayer = Layer.effect(Store, make);`,
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nconst clockLayer = Layer.succeed(Clock, clock);`,
      ],
      invalid: [
        {
          code: `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nexport const storeLayer = Layer.effect(Store, make);`,
          errors: 1,
        },
        {
          code: `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nconst storeLayer = Layer.succeed(Store, store).pipe(Layer.provide(baseLayer));`,
          errors: 1,
        },
      ],
    }
  );

  ruleTester.run(
    "requires yielded services to bind to camelCase of their class name",
    serviceConventionsRule,
    {
      valid: [
        `const run = Effect.gen(function* () { const mailer = yield* Mailer; });`,
        `const run = Effect.gen(function* () { const fileSystem = yield* FileSystem.FileSystem; });`,
        `const run = Effect.gen(function* () { const now = yield* DateTime.now; });`,
        `const run = Effect.gen(function* () { const isDev = yield* Alchemy.ALCHEMY_DEV; });`,
        `const run = Effect.gen(function* () { const stored = yield* store.get(id); });`,
      ],
      invalid: [
        {
          code: `const run = Effect.gen(function* () { const mail = yield* Mailer; });`,
          errors: 1,
        },
        {
          code: `const run = Effect.gen(function* () { const fs = yield* FileSystem.FileSystem; });`,
          errors: 1,
        },
        {
          code: `const run = Effect.gen(function* () { const repository = yield* ClientRepository; });`,
          errors: 1,
        },
      ],
    }
  );
});
