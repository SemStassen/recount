import type { RepositoryError } from "@recount/kernel";
import type { Effect } from "effect";
import { Context } from "effect";

import type { User } from "./user.entity.ts";

interface UserRepositoryShape {
  readonly insert: (
    user: User
  ) => Effect.Effect<User, RepositoryError.Unexpected>;
}

export class UserRepository extends Context.Service<
  UserRepository,
  UserRepositoryShape
>()("@recount/identity/UserRepository") {}
