import { Database } from "@recount/db";
import type { IntegrationProvider } from "@recount/domain/integrations";
import type { ExternalScopeId } from "@recount/kernel";
import { WorkspaceActor } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";

interface ImportLockShape {
  readonly acquire: (externalScope: {
    provider: IntegrationProvider;
    externalScopeId: ExternalScopeId;
  }) => Effect.Effect<void>;
}

/**
 * Serializes Imports from one external scope in a Workspace. Call it inside
 * Transaction.run. A second Import waits until the first one commits, and then
 * reads its links, so both do not create the same Client.
 */
export class ImportLock extends Context.Service<ImportLock, ImportLockShape>()(
  "@recount/runtime-server/integrations/ImportLock"
) {
  static readonly layer = Layer.effect(
    ImportLock,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      return ImportLock.of({
        acquire: Effect.fn("ImportLock.acquire")(function* ({
          provider,
          externalScopeId,
        }) {
          const key = `import:${workspaceActor.workspaceId}:${provider}:${externalScopeId}`;

          // The lock is released when the transaction ends.
          yield* database.drizzle
            .execute(
              sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`
            )
            .pipe(Effect.orDie);
        }),
      });
    })
  );
}
