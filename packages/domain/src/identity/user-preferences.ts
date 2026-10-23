import { Weekday } from "@recount/kernel";
import { Effect, Schema } from "effect";

/**
 * A person's own choices that follow them across Workspaces and devices. The defaults here are
 * what a person has before choosing anything.
 */
export const UserPreferences = Schema.Struct({
  weekStartsOn: Weekday.pipe(
    Schema.withConstructorDefault(Effect.succeed("monday" as const))
  ),
});

export type UserPreferences = typeof UserPreferences.Type;

export const UserPreferencesPatch = Schema.Struct({
  weekStartsOn: Schema.optionalKey(Weekday),
});

export type UserPreferencesPatch = typeof UserPreferencesPatch.Type;

export function updateUserPreferences(
  preferences: UserPreferences,
  patch: UserPreferencesPatch
): UserPreferences {
  return UserPreferences.make({ ...preferences, ...patch });
}
