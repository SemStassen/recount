import { ClientId } from "@recount/kernel";
import { Schema } from "effect";

export class ClientNotFoundError extends Schema.TaggedError<ClientNotFoundError>()(
  "client/ClientNotFoundError",
  { clientId: ClientId }
) {}

export class ClientInUseError extends Schema.TaggedError<ClientInUseError>()(
  "client/ClientInUseError",
  { clientId: ClientId }
) {}
