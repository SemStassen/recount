import { Schema } from "effect";

import { UserPreferencesPatch } from "./user-preferences.ts";

export const UpdateUserPreferencesCommand = Schema.Struct({
  patch: UserPreferencesPatch,
});

export type UpdateUserPreferencesCommand =
  typeof UpdateUserPreferencesCommand.Type;
