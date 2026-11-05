import { Context, Effect, Layer } from "effect";

import { ClientLinkRepository } from "./client/client-link-repository.ts";
import type { LinkClientCommand, LinkProjectCommand } from "./commands.ts";
import { ProjectLinkRepository } from "./project/project-link-repository.ts";

interface LinkOperationsShape {
  readonly linkClient: (command: LinkClientCommand) => Effect.Effect<void>;
  readonly linkProject: (command: LinkProjectCommand) => Effect.Effect<void>;
}

/** Writes the links between local records and external records. The caller's transaction holds them. */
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
        linkClient: Effect.fn("LinkOperations.linkClient")(function* (command) {
          yield* clientLinkRepository.upsert(command);
        }),
        linkProject: Effect.fn("LinkOperations.linkProject")(
          function* (command) {
            yield* projectLinkRepository.insert(command);
          }
        ),
      });
    })
  );
}
