import type { WorkspaceWriteOrder, ClientId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ClientInUseError, ClientNotFoundError } from "./client-errors.ts";
import type { Client } from "./client.ts";

interface ClientRepositoryShape {
  readonly getById: (
    id: ClientId
  ) => Effect.Effect<Client, ClientNotFoundError, WorkspaceWriteOrder>;
  readonly insert: (
    client: Client
  ) => Effect.Effect<Client, never, WorkspaceWriteOrder>;
  readonly update: (
    client: Client
  ) => Effect.Effect<Client, never, WorkspaceWriteOrder>;
  readonly delete: (
    client: Client
  ) => Effect.Effect<void, ClientInUseError, WorkspaceWriteOrder>;
}

export class ClientRepository extends Context.Service<
  ClientRepository,
  ClientRepositoryShape
>()("@recount/domain/client/ClientRepository") {}
