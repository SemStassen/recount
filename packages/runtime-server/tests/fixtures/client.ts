import { clientsTable } from "@recount/db";
import { Client, ClientName } from "@recount/domain/client";
import { ClientRow } from "@recount/domain/client/ports";
import type { Workspace } from "@recount/domain/workspace";
import { ClientId, generateUUID } from "@recount/kernel";
import { Schema } from "effect";
import type { DateTime } from "effect";

import { given } from "./given.ts";

/** Construct a Client without persisting it; `givenClient` places it in a Workspace. */
export const makeClientFixture = ({
  name = "Test client",
  archivedAt = null,
}: {
  readonly name?: string;
  readonly archivedAt?: DateTime.Utc | null;
} = {}) =>
  Client.make({
    id: ClientId.make(generateUUID()),
    name: ClientName.make(name),
    archivedAt,
  });

export const givenClient = ({
  workspace,
  client,
}: {
  readonly workspace: Workspace;
  readonly client: Client;
}) =>
  given(clientsTable, {
    ...Schema.encodeSync(ClientRow)(client),
    workspaceId: workspace.id,
  });
