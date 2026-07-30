import type { RepositoryError } from "@recount/kernel";
import { Effect, Context, Layer, Schema } from "effect";

import { WorkspaceMemberRepository } from "./workspace-member-repository.service";
import { WorkspaceMember } from "./workspace-member.entity";

type WorkspaceMemberCreate = Parameters<
  typeof WorkspaceMember.create.makeEffect
>[0];

export class WorkspaceMemberValidationError extends Schema.TaggedErrorClass<WorkspaceMemberValidationError>()(
  "workspace-member/WorkspaceMemberValidationError",
  {
    cause: Schema.Unknown,
  }
) {}

interface WorkspaceMemberModuleShape {
  readonly create: (
    workspaceMember: WorkspaceMemberCreate
  ) => Effect.Effect<
    typeof WorkspaceMember.entity.Type,
    RepositoryError.Unexpected | WorkspaceMemberValidationError
  >;
}

export class WorkspaceMemberModule extends Context.Service<
  WorkspaceMemberModule,
  WorkspaceMemberModuleShape
>()("@recount/workspace-member/WorkspaceMemberModule") {
  static readonly layer = Layer.effect(
    WorkspaceMemberModule,
    Effect.gen(function* () {
      const workspaceMemberRepo = yield* WorkspaceMemberRepository;

      return WorkspaceMemberModule.of({
        create: Effect.fn("workspaceMemberModule.create")(
          function* (workspaceMember) {
            const workspaceMemberDraft =
              yield* WorkspaceMember.create.makeEffect(workspaceMember);

            return yield* workspaceMemberRepo.insert(workspaceMemberDraft);
          },
          Effect.catchTags({
            SchemaError: (e) =>
              Effect.fail(
                new WorkspaceMemberValidationError({
                  cause: e,
                })
              ),
          })
        ),
      });
    })
  );
}
