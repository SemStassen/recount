import { Effect, Schema } from "effect";
import { Atom } from "effect/reactivity";

import { localStorageAtomRuntime } from "#runtime/local-storage.ts";

export const ThemePreference = Schema.Literals(["light", "dark", "system"]);

export type ThemePreference = typeof ThemePreference.Type;

/** A missing or unreadable field falls back on its own, so one bad value never resets the others. */
const withFallback =
  <S extends Schema.Top>(fallback: S["Type"] & S["Encoded"]) =>
  (schema: S) =>
    schema.pipe(
      Schema.catchDecoding(() => Effect.succeedSome(fallback)),
      Schema.withDecodingDefaultKey(Effect.succeed(fallback))
    );

const Settings = Schema.Struct({
  /** How Recount looks; "system" follows the operating system. */
  theme: ThemePreference.pipe(withFallback("system")),
  sidebarOpen: Schema.Boolean.pipe(withFallback(true)),
});

/** Settings that belong to this device rather than to the signed-in person. */
export const settingsAtom = Atom.kvs({
  runtime: localStorageAtomRuntime,
  key: "recount.settings",
  schema: Settings,
  defaultValue: () => Schema.decodeSync(Settings)({}),
  mode: "sync",
}).pipe(Atom.keepAlive);

const settingAtom = <K extends keyof typeof Settings.Type>(key: K) =>
  Atom.writable(
    (get) => get(settingsAtom)[key],
    (ctx, value: (typeof Settings.Type)[K]) => {
      ctx.set(settingsAtom, { ...ctx.get(settingsAtom), [key]: value });
    }
  );

export const themePreferenceAtom = settingAtom("theme");

export const sidebarOpenAtom = settingAtom("sidebarOpen");

const systemPrefersDarkAtom = Atom.make((get) => {
  const query = window.matchMedia("(prefers-color-scheme: dark)");

  const onChange = (event: MediaQueryListEvent) => {
    get.setSelf(event.matches);
  };

  query.addEventListener("change", onChange);
  get.addFinalizer(() => {
    query.removeEventListener("change", onChange);
  });

  return query.matches;
});

export const isDarkThemeAtom = Atom.make((get) => {
  const preference = get(themePreferenceAtom);

  return preference === "system"
    ? get(systemPrefersDarkAtom)
    : preference === "dark";
});
