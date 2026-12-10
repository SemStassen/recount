import { Effect, Schema } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

import { localStorageAtomRuntime } from "#runtime/runtime.ts";

export const ThemePreference = Schema.Literals(["light", "dark", "system"]);

export type ThemePreference = typeof ThemePreference.Type;

export const CalendarDayCount = Schema.Literals([1, 2, 3, 4, 5, 6, 7]);

export type CalendarDayCount = typeof CalendarDayCount.Type;

// Each key has its own default, so a setting added later doesn't reset what is already stored.
const Settings = Schema.Struct({
  theme: ThemePreference.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("system" as const))
  ),
  isNavigationSidebarOpen: Schema.Boolean.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(true))
  ),
  calendarDayCount: CalendarDayCount.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(1 as const))
  ),
  isProjectPropertiesPanelOpen: Schema.Boolean.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(true))
  ),
  isAgentActivityPromptDismissed: Schema.Boolean.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(false))
  ),
});

type Settings = typeof Settings.Type;

const settingsAtom = Atom.kvs({
  runtime: localStorageAtomRuntime,
  key: "recount.settings",
  schema: Settings,
  defaultValue: () => Schema.decodeSync(Settings)({}),
  mode: "sync",
}).pipe(Atom.keepAlive);

function settingAtom<Key extends keyof Settings>(key: Key) {
  return Atom.writable(
    (get) => get(settingsAtom)[key],
    (ctx, value: Settings[Key]) => {
      ctx.set(settingsAtom, { ...ctx.get(settingsAtom), [key]: value });
    }
  );
}

export const themePreferenceAtom = settingAtom("theme");

export const isNavigationSidebarOpenAtom = settingAtom(
  "isNavigationSidebarOpen"
);

export const calendarDayCountAtom = settingAtom("calendarDayCount");

export const isProjectPropertiesPanelOpenAtom = settingAtom(
  "isProjectPropertiesPanelOpen"
);

export const isAgentActivityPromptDismissedAtom = settingAtom(
  "isAgentActivityPromptDismissed"
);

export const setDeviceSetting = Effect.fnUntraced(function* <
  Key extends keyof Settings,
>(key: Key, value: Settings[Key]) {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  atomRegistry.update(settingsAtom, (settings) => ({
    ...settings,
    [key]: value,
  }));
});
