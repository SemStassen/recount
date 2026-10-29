import { Effect, Schema } from "effect";
import { Atom } from "effect/reactivity";

import { localStorageAtomRuntime } from "#runtime/local-storage.ts";

export const ThemePreference = Schema.Literals(["light", "dark", "system"]);

export type ThemePreference = typeof ThemePreference.Type;

export const CalendarDayCount = Schema.Literals([1, 2, 3, 4, 5, 6, 7]);

export type CalendarDayCount = typeof CalendarDayCount.Type;

// Each key has its own default, so a setting added later doesn't reset what is already stored.
const Settings = Schema.Struct({
  theme: ThemePreference.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("system" as const))
  ),
  isSidebarOpen: Schema.Boolean.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(true))
  ),
  calendarDayCount: CalendarDayCount.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(1 as const))
  ),
});

const settingsAtom = Atom.kvs({
  runtime: localStorageAtomRuntime,
  key: "recount.settings",
  schema: Settings,
  defaultValue: () => Schema.decodeSync(Settings)({}),
  mode: "sync",
}).pipe(Atom.keepAlive);

export const themePreferenceAtom = Atom.writable(
  (get) => get(settingsAtom).theme,
  (ctx, theme: ThemePreference) => {
    ctx.set(settingsAtom, { ...ctx.get(settingsAtom), theme });
  }
);

export const sidebarOpenAtom = Atom.writable(
  (get) => get(settingsAtom).isSidebarOpen,
  (ctx, isSidebarOpen: boolean) => {
    ctx.set(settingsAtom, { ...ctx.get(settingsAtom), isSidebarOpen });
  }
);

export const calendarDayCountAtom = Atom.writable(
  (get) => get(settingsAtom).calendarDayCount,
  (ctx, calendarDayCount: CalendarDayCount) => {
    ctx.set(settingsAtom, { ...ctx.get(settingsAtom), calendarDayCount });
  }
);
