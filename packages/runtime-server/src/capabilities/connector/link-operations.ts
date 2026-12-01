import { Context, Effect, Layer } from "effect";

import { ClientLinkRepository } from "./client/client-link-repository.ts";
import type { ClientLink } from "./client/client-link.ts";
import { ProjectLinkRepository } from "./project/project-link-repository.ts";
import type { ProjectLink } from "./project/project-link.ts";

interface LinkOperationsShape {
  /** A later link for the same external client replaces it. */
  readonly linkClient: (link: ClientLink) => Effect.Effect<void>;
  readonly linkProject: (link: ProjectLink) => Effect.Effect<void>;
}

/** Writes Client and Project Links. Only Imports call it, inside their Command's transaction. */
export class LinkOperations extends Context.Service<
  LinkOperations,
  LinkOperationsShape
>()("@recount/runtime-server/connector/LinkOperations") {
  static readonly layer = Layer.effect(
    LinkOperations,
    Effect.gen(function* () {
      const clientLinkRepository = yield* ClientLinkRepository;
      const projectLinkRepository = yield* ProjectLinkRepository;

      return LinkOperations.of({
        linkClient: Effect.fn("LinkOperations.linkClient")(function* (link) {
          yield* clientLinkRepository.upsert(link);
        }),
        linkProject: Effect.fn("LinkOperations.linkProject")(function* (link) {
          yield* projectLinkRepository.insert(link);
        }),
      });
    })
  );
}
