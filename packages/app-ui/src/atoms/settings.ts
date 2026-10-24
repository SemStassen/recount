import { Effect, Schema } from "effect";
import { Atom } from "effect/reactivity";

import {
  ReportGrouping,
  ReportPeriod,
} from "#features/reports/report-period.ts";
import { localStorageAtomRuntime } from "#runtime/local-storage.ts";

export const ThemePreference = Schema.Literals(["light", "dark", "system"]);

export type ThemePreference = typeof ThemePreference.Type;

// Each key has its own default, so a setting added later doesn't reset what is already stored.
const Settings = Schema.Struct({
  theme: ThemePreference.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("system" as const))
  ),
  isSidebarOpen: Schema.Boolean.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(true))
  ),
  reportPeriod: ReportPeriod.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("week" as const))
  ),
  reportGrouping: ReportGrouping.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("project" as const))
  ),
});

export const settingsAtom = Atom.kvs({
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

export const reportPeriodAtom = Atom.writable(
  (get) => get(settingsAtom).reportPeriod,
  (ctx, reportPeriod: ReportPeriod) => {
    ctx.set(settingsAtom, { ...ctx.get(settingsAtom), reportPeriod });
  }
);

export const reportGroupingAtom = Atom.writable(
  (get) => get(settingsAtom).reportGrouping,
  (ctx, reportGrouping: ReportGrouping) => {
    ctx.set(settingsAtom, { ...ctx.get(settingsAtom), reportGrouping });
  }
);
