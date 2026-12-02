import { describe, expect, it, vi } from "vite-plus/test";

import { commandMenuCatalogue } from "../../src/features/command-menu/command-menu-catalogue.ts";
import { hotkeys } from "../../src/lib/hotkeys.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const catalogueActions = Object.values(commandMenuCatalogue).flat();

describe("command menu catalogue", () => {
  it("lists each action once", () => {
    const ids = catalogueActions.map((action) => action.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every shortcut one meaning", () => {
    const keys = Object.values(hotkeys).map((hotkey) =>
      [hotkey].flat().join(" ")
    );

    expect(new Set(keys).size).toBe(keys.length);
  });

  it("leaves shortcuts that start with G to pages", () => {
    expect(
      catalogueActions.flatMap((action) =>
        action.hotkey === undefined ? [] : [action.hotkey]
      )
    ).not.toContainEqual(expect.stringMatching(/^G/u));
  });
});
