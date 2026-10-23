import { Schema } from "effect";
import { Atom } from "effect/reactivity";

import { localStorageAtomRuntime } from "#runtime/local-storage.ts";

export const ThemePreference = Schema.Literals(["light", "dark", "system"]);

export type ThemePreference = typeof ThemePreference.Type;

/** How Recount looks on this device; "system" follows the operating system. */
export const themePreferenceAtom = Atom.kvs({
  runtime: localStorageAtomRuntime,
  key: "recount.theme",
  schema: ThemePreference,
  defaultValue: () => "system" as const,
  mode: "sync",
}).pipe(Atom.keepAlive);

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
