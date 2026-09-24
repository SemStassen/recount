import { Effect } from "effect";

import type { Client } from "#/client/index.ts";

import { ClientNotAssignableError } from "./project-errors.ts";

export function validateClientAssignment(
  client: Client
): Effect.Effect<void, ClientNotAssignableError> {
  if (client.archivedAt !== null) {
    return Effect.fail(new ClientNotAssignableError({ clientId: client.id }));
  }

  return Effect.void;
}
