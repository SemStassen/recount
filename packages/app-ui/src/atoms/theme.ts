import { Atom } from "effect/reactivity";

import { themePreferenceAtom } from "./settings.ts";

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
