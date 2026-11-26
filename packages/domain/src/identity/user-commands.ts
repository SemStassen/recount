import { UserCommand } from "@recount/kernel";

import { UserPreferences, UserPreferencesPatch } from "./user-preferences.ts";

export const UpdateUserPreferencesCommand = UserCommand(
  "identity/UpdateUserPreferences",
  { patch: UserPreferencesPatch },
  { rejects: [], success: UserPreferences }
);

export type UpdateUserPreferencesCommand =
  typeof UpdateUserPreferencesCommand.Type;
