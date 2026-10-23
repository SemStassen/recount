import { AtomRegistry } from "effect/reactivity";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  settingsAtom,
  sidebarOpenAtom,
  themePreferenceAtom,
} from "./settings.ts";

const stubLocalStorage = (entries: Record<string, string>) => {
  const values = new Map(Object.entries(entries));

  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
    clear: () => {
      values.clear();
    },
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() {
      return values.size;
    },
  });

  return values;
};

describe("device settings", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("falls back per field, so one unreadable value keeps the others", () => {
    stubLocalStorage({
      "recount.settings": JSON.stringify({ theme: "neon", sidebarOpen: false }),
    });

    const registry = AtomRegistry.make();

    expect(registry.get(themePreferenceAtom)).toBe("system");
    expect(registry.get(sidebarOpenAtom)).toBe(false);
  });

  it("writes one setting without dropping the others", () => {
    const values = stubLocalStorage({});
    const registry = AtomRegistry.make();

    registry.set(sidebarOpenAtom, false);
    registry.set(themePreferenceAtom, "dark");

    expect(registry.get(settingsAtom)).toStrictEqual({
      theme: "dark",
      sidebarOpen: false,
    });
    expect(JSON.parse(values.get("recount.settings") ?? "null")).toStrictEqual({
      theme: "dark",
      sidebarOpen: false,
    });
  });
});
