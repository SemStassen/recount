import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { UserPreferences } from "./user-preferences.ts";

interface UserPreferencesRepositoryShape {
  readonly find: Effect.Effect<Option.Option<UserPreferences>>;
  readonly upsert: (
    preferences: UserPreferences
  ) => Effect.Effect<UserPreferences>;
}

export class UserPreferencesRepository extends Context.Service<
  UserPreferencesRepository,
  UserPreferencesRepositoryShape
>()("@recount/domain/identity/UserPreferencesRepository") {}
