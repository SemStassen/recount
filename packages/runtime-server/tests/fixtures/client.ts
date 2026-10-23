import { Client, ClientName } from "@recount/domain/client";
import { ClientId, generateUUID } from "@recount/kernel";
import type { DateTime } from "effect";

/** Construct a Client without persisting it; `Given.Client` places it in a Workspace. */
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
