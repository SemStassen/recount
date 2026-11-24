import { UserCommand } from "@recount/kernel";

import { UserPreferencesPatch } from "./user-preferences.ts";

export const UpdateUserPreferencesCommand = UserCommand(
  "identity/UpdateUserPreferences",
  { patch: UserPreferencesPatch },
  { rejects: [] }
);

export type UpdateUserPreferencesCommand =
  typeof UpdateUserPreferencesCommand.Type;
