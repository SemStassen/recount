import { Context } from "effect";
import type { Effect } from "effect";

import type { UserPreferences } from "./user-preferences.ts";

interface UserPreferencesRepositoryShape {
  readonly get: Effect.Effect<UserPreferences>;
  readonly update: (
    preferences: UserPreferences
  ) => Effect.Effect<UserPreferences>;
}

/** The acting user's own preferences; no Workspace is involved. */
export class UserPreferencesRepository extends Context.Service<
  UserPreferencesRepository,
  UserPreferencesRepositoryShape
>()("@recount/identity/UserPreferencesRepository") {}
