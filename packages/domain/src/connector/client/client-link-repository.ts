import { Context } from "effect";
import type { Effect } from "effect";

import type { ClientLink } from "./client-link.ts";

interface ClientLinkRepositoryShape {
  /** Sets the link of its external client, replacing a link to another Client. */
  readonly upsert: (clientLink: ClientLink) => Effect.Effect<void>;
}

export class ClientLinkRepository extends Context.Service<
  ClientLinkRepository,
  ClientLinkRepositoryShape
>()("@recount/domain/connector/ClientLinkRepository") {}
