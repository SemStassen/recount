import { ClockFormat, Weekday } from "@recount/kernel";
import { Effect, Schema } from "effect";

export const UserPreferences = Schema.Struct({
  weekStartsOn: Weekday.pipe(
    Schema.withConstructorDefault(Effect.succeed("monday" as const))
  ),
  clockFormat: ClockFormat.pipe(
    Schema.withConstructorDefault(Effect.succeed("24h" as const))
  ),
});

export type UserPreferences = typeof UserPreferences.Type;

export const UserPreferencesPatch = Schema.Struct({
  weekStartsOn: Schema.optionalKey(Weekday),
  clockFormat: Schema.optionalKey(ClockFormat),
});

export type UserPreferencesPatch = typeof UserPreferencesPatch.Type;
