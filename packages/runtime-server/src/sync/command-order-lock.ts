import { Database } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";

interface CommandOrderLockShape {
  /**
   * Holds the Command order of the acting Workspace until the transaction ends. Command Log
   * appends of one Workspace thus run one at a time, so `seq` increases in commit order and a
   * reader at a position misses nothing.
   */
  readonly acquire: Effect.Effect<void>;
}

export class CommandOrderLock extends Context.Service<
  CommandOrderLock,
  CommandOrderLockShape
>()("@recount/runtime-server/CommandOrderLock") {
  static readonly layer = Layer.effect(
    CommandOrderLock,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      return CommandOrderLock.of({
        acquire: database.drizzle
          .execute(
            sql`select pg_advisory_xact_lock(hashtextextended(${`command-log:${workspaceActor.workspaceId}`}, 0))`
          )
          .pipe(Effect.asVoid, Effect.orDie),
      });
    })
  );
}
