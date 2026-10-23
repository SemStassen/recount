import { Weekday } from "@recount/kernel";
import { Schema } from "effect";

/** A person's own choices that follow them across Workspaces and devices. */
export const UserPreferences = Schema.Struct({
  weekStartsOn: Weekday,
});

export type UserPreferences = typeof UserPreferences.Type;

export const UserPreferencesPatch = Schema.Struct({
  weekStartsOn: Schema.optionalKey(UserPreferences.fields.weekStartsOn),
});

export type UserPreferencesPatch = typeof UserPreferencesPatch.Type;

export function updateUserPreferences(
  preferences: UserPreferences,
  patch: UserPreferencesPatch
): UserPreferences {
  return UserPreferences.make({ ...preferences, ...patch });
}
