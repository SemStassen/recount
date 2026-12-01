import type { ClientId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ClientNotFoundError } from "./client-errors.ts";
import type { Client } from "./client.ts";

interface ClientLookupRepositoryShape {
  readonly getById: (
    id: ClientId
  ) => Effect.Effect<Client, ClientNotFoundError>;
  readonly listByIds: (
    ids: ReadonlyArray<ClientId>
  ) => Effect.Effect<ReadonlyArray<Client>>;
}

export class ClientLookupRepository extends Context.Service<
  ClientLookupRepository,
  ClientLookupRepositoryShape
>()("@recount/domain/client/ClientLookupRepository") {}
