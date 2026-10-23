import { WeekStartsOn } from "@recount/kernel";
import { Schema } from "effect";

/** A person's own choices that follow them across Workspaces and devices. */
export const UserPreferences = Schema.Struct({
  weekStartsOn: WeekStartsOn,
});

export type UserPreferences = typeof UserPreferences.Type;

export const UserPreferencesPatch = Schema.Struct({
  weekStartsOn: Schema.optionalKey(UserPreferences.fields.weekStartsOn),
});

export type UserPreferencesPatch = typeof UserPreferencesPatch.Type;
