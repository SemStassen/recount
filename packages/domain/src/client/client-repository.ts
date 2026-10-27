import { Context } from "effect";
import type { Effect } from "effect";

import type { ClientInUseError, ClientNotFoundError } from "./client-errors.ts";
import type { Client } from "./client.ts";

interface ClientRepositoryShape {
  readonly insert: (client: Client) => Effect.Effect<Client>;
  readonly update: (
    client: Client
  ) => Effect.Effect<Client, ClientNotFoundError>;
  readonly delete: (
    client: Client
  ) => Effect.Effect<void, ClientInUseError | ClientNotFoundError>;
}

export class ClientRepository extends Context.Service<
  ClientRepository,
  ClientRepositoryShape
>()("@recount/client/ClientRepository") {}
