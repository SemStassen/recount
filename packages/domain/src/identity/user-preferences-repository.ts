import { Context } from "effect";
import type { Effect } from "effect";

import type {
  UserPreferences,
  UserPreferencesPatch,
} from "./user-preferences.ts";

interface UserPreferencesRepositoryShape {
  /**
   * Writes only the fields of the patch, in one statement. Thus two concurrent patches of
   * different fields both persist.
   */
  readonly upsert: (
    patch: UserPreferencesPatch
  ) => Effect.Effect<UserPreferences>;
}

export class UserPreferencesRepository extends Context.Service<
  UserPreferencesRepository,
  UserPreferencesRepositoryShape
>()("@recount/domain/identity/UserPreferencesRepository") {}
