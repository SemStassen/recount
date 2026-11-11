import type { ClientId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ClientNotFoundError } from "./client-errors.ts";
import type { Client } from "./client.ts";

interface ClientLookupRepositoryShape {
  readonly getById: (
    id: ClientId
  ) => Effect.Effect<Client, ClientNotFoundError>;
}

export class ClientLookupRepository extends Context.Service<
  ClientLookupRepository,
  ClientLookupRepositoryShape
>()("@recount/domain/client/ClientLookupRepository") {}
