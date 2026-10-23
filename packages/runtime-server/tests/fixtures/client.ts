import { Client, ClientName } from "@recount/domain/client";
import { ClientId, generateUUID } from "@recount/kernel";
import type { DateTime } from "effect";

import type { WorkspaceFixture } from "./workspace.ts";

export type ClientFixture = ReturnType<typeof makeClientFixture>;

/** Construct a Client in a Workspace without persisting it. */
export const makeClientFixture = ({
  workspace,
  name = "Test client",
  archivedAt = null,
}: {
  readonly workspace: WorkspaceFixture;
  readonly name?: string;
  readonly archivedAt?: DateTime.Utc | null;
}) => ({
  _tag: "Client" as const,
  workspaceId: workspace.id,
  ...Client.make({
    id: ClientId.make(generateUUID()),
    name: ClientName.make(name),
    archivedAt,
  }),
});
