import type { ClientId, RepositoryError } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ClientNotFoundError } from "./client-errors.ts";
import type { Client } from "./client.ts";

interface ClientLookupRepositoryShape {
  readonly getById: (
    id: ClientId
  ) => Effect.Effect<Client, ClientNotFoundError | RepositoryError.Unexpected>;
}

/**
 * Workspace-scoped facts for command-side reference checks, without write access.
 * Call inside Transaction.run. A found entity must remain protected from
 * concurrent modification or deletion until the outer transaction completes.
 */
export class ClientLookupRepository extends Context.Service<
  ClientLookupRepository,
  ClientLookupRepositoryShape
>()("@recount/client/ClientLookupRepository") {}
