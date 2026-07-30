import type { RepositoryError } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import { UserRepository } from "./user-repository.service";
import { User } from "./user.entity";

export class UserValidationError extends Schema.TaggedErrorClass<UserValidationError>()(
  "identity/UserValidationError",
  {
    cause: Schema.Unknown,
  }
) {}

interface IdentityModuleShape {
  readonly createUser: (
    user: typeof User.create.Type
  ) => Effect.Effect<
    typeof User.entity.Type,
    RepositoryError.Unexpected | UserValidationError
  >;
}

export class IdentityModule extends Context.Service<
  IdentityModule,
  IdentityModuleShape
>()("@recount/identity/IdentityModule") {
  static readonly layer = Layer.effect(
    IdentityModule,
    Effect.gen(function* () {
      const userRepo = yield* UserRepository;

      return IdentityModule.of({
        createUser: Effect.fn("identityModule.createUser")(
          function* (user) {
            const userEntity = yield* User.makeEffect(user);

            return yield* userRepo.insert(userEntity);
          },
          Effect.catchTags({
            SchemaError: (e) =>
              Effect.fail(new UserValidationError({ cause: e })),
          })
        ),
      });
    })
  );
}
