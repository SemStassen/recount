import { UserCommand } from "@recount/kernel";

import { UserPreferencesPatch } from "./user-preferences.ts";

export const UpdateUserPreferencesCommand = UserCommand(
  { patch: UserPreferencesPatch },
  { rejects: [] }
);

export type UpdateUserPreferencesCommand =
  typeof UpdateUserPreferencesCommand.Type;
