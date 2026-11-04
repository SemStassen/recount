import { Context, Effect, Layer } from "effect";

import { ClientIntegrationRepository } from "./client/client-integration-repository.ts";
import type { LinkClientCommand, LinkProjectCommand } from "./commands.ts";
import { ProjectIntegrationRepository } from "./project/project-integration-repository.ts";

interface LinkOperationsShape {
  readonly linkClient: (command: LinkClientCommand) => Effect.Effect<void>;
  readonly linkProject: (command: LinkProjectCommand) => Effect.Effect<void>;
}

/** Writes the links between local records and external records. The caller's transaction holds them. */
export class LinkOperations extends Context.Service<
  LinkOperations,
  LinkOperationsShape
>()("@recount/runtime-server/connections/LinkOperations") {
  static readonly layer = Layer.effect(
    LinkOperations,
    Effect.gen(function* () {
      const clientIntegrationRepository = yield* ClientIntegrationRepository;
      const projectIntegrationRepository = yield* ProjectIntegrationRepository;

      return LinkOperations.of({
        linkClient: Effect.fn("LinkOperations.linkClient")(function* (command) {
          yield* clientIntegrationRepository.upsert(command);
        }),
        linkProject: Effect.fn("LinkOperations.linkProject")(
          function* (command) {
            yield* projectIntegrationRepository.insert(command);
          }
        ),
      });
    })
  );
}
