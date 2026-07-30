import type { RepositoryError } from "@recount/kernel";
import type { Effect } from "effect";
import { Context } from "effect";

import type { User } from "./user.entity";

interface UserRepositoryShape {
  readonly insert: (
    user: typeof User.entity.Type
  ) => Effect.Effect<typeof User.entity.Type, RepositoryError.Unexpected>;
}

export class UserRepository extends Context.Service<
  UserRepository,
  UserRepositoryShape
>()("@recount/identity/UserRepository") {}
