import type { RepositoryError } from "@recount/kernel";
import { generateUUID, IntegrationId } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";
import * as S from "effect/Schema";

import { IntegrationNotFoundError } from "./integration-errors.ts";
import { IntegrationRepository } from "./integration-repository.ts";
import { Integration, IntegrationProvider } from "./integration.ts";

export const CreateIntegrationCommand = S.Struct({
  id: IntegrationId.pipe(
    S.withConstructorDefault(
      Effect.sync(() => IntegrationId.make(generateUUID()))
    )
  ),
  provider: IntegrationProvider,
});
export type CreateIntegrationCommand = typeof CreateIntegrationCommand.Type;

export const DeleteIntegrationCommand = S.Struct({
  id: IntegrationId,
});
export type DeleteIntegrationCommand = typeof DeleteIntegrationCommand.Type;

interface IntegrationCommandsShape {
  readonly create: (
    command: CreateIntegrationCommand
  ) => Effect.Effect<Integration, RepositoryError.Unexpected>;
  // readonly update: (
  //   command: UpdateProjectCommand
  // ) => Effect.Effect<
  //   Project,
  //   ProjectNotFoundError | RepositoryError.Unexpected
  // >;
  readonly delete: (
    command: DeleteIntegrationCommand
  ) => Effect.Effect<
    void,
    IntegrationNotFoundError | RepositoryError.Unexpected
  >;
}

export class IntegrationCommands extends Context.Service<
  IntegrationCommands,
  IntegrationCommandsShape
>()("@recount/integrations/IntegrationCommands") {
  static readonly layer = Layer.effect(
    IntegrationCommands,
    Effect.gen(function* () {
      const integrationRepo = yield* IntegrationRepository;

      return IntegrationCommands.of({
        create: Effect.fn("IntegrationCommands.create")(function* (command) {
          return yield* integrationRepo.insert(Integration.make(command));
        }),
        // update: Effect.fn("ProjectCommands.update")(function* (command) {
        //   const project = yield* projectRepo.findById(command.id).pipe(
        //     Effect.flatMap(
        //       Option.match({
        //         onNone: () =>
        //           Effect.fail(
        //             new ProjectNotFoundError({ projectId: command.id })
        //           ),
        //         onSome: Effect.succeed,
        //       })
        //     )
        //   );

        //   const updated = updateProject(project, command.patch);

        //   return yield* projectRepo.update(updated);
        // }),
        delete: Effect.fn("IntegrationCommands.delete")(function* (command) {
          const integration = yield* integrationRepo.findById(command.id).pipe(
            Effect.flatMap(
              Option.match({
                onNone: () =>
                  Effect.fail(
                    new IntegrationNotFoundError({ integrationId: command.id })
                  ),
                onSome: Effect.succeed,
              })
            )
          );

          yield* integrationRepo.delete(integration);

          return yield* Effect.void;
        }),
      });
    })
  );
}
