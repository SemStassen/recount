import { ClientId } from "@recount/kernel";
import { Schema } from "effect";

export class ClientNotFoundError extends Schema.TaggedError<ClientNotFoundError>()(
  "client/ClientNotFoundError",
  { clientId: ClientId }
) {}
