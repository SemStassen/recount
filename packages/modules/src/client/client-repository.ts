import type { RepositoryError } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ClientNotFoundError } from "./client-errors.ts";
import type { Client } from "./client.ts";

interface ClientRepositoryShape {
  readonly insert: (
    client: Client
  ) => Effect.Effect<Client, RepositoryError.Unexpected>;
  readonly update: (
    client: Client
  ) => Effect.Effect<Client, ClientNotFoundError | RepositoryError.Unexpected>;
  readonly delete: (
    client: Client
  ) => Effect.Effect<void, ClientNotFoundError | RepositoryError.Unexpected>;
}

export class ClientRepository extends Context.Service<
  ClientRepository,
  ClientRepositoryShape
>()("@recount/client/ClientRepository") {}
