import { describe, expect, it } from "vite-plus/test";

import { commandMenuCatalogue } from "../../src/features/command-menu/command-menu-catalogue.ts";

describe("command menu catalogue", () => {
  it("lists each action once", () => {
    const ids = Object.values(commandMenuCatalogue)
      .flat()
      .map((action) => action.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});
