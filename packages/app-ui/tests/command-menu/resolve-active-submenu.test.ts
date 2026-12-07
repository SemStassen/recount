import { describe, expect, it } from "vite-plus/test";

import { resolveActiveSubmenu } from "../../src/features/command-menu/command-menu-entry.tsx";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
  CommandMenuSubmenu,
} from "../../src/features/command-menu/command-menu-entry.tsx";

const toSubmenuEntry = (submenu: CommandMenuSubmenu): CommandMenuEntry => ({
  kind: "submenu",
  id: `entry:${submenu.id}`,
  label: submenu.title,
  searchText: submenu.title,
  icon: null,
  submenu,
});

const toGroup = (
  entries: ReadonlyArray<CommandMenuEntry>
): CommandMenuEntryGroup => ({ id: "group", label: "Group", items: entries });

const chooseRole: CommandMenuSubmenu = {
  id: "choose-role",
  title: "Choose role",
  placeholder: "Choose role…",
  groups: [],
};

const changeRole: CommandMenuSubmenu = {
  id: "change-role",
  title: "Change role",
  placeholder: "Change role…",
  groups: [toGroup([toSubmenuEntry(chooseRole)])],
};

const rootGroups = [toGroup([toSubmenuEntry(changeRole)])];

describe(resolveActiveSubmenu, () => {
  it("opens a submenu inside a submenu", () => {
    expect(
      resolveActiveSubmenu(rootGroups, ["change-role", "choose-role"])
    ).toBe(chooseRole);
  });

  it("stays at the deepest submenu it can still find", () => {
    expect(resolveActiveSubmenu(rootGroups, ["change-role", "gone"])).toBe(
      changeRole
    );
  });

  it("shows the root when the path is empty", () => {
    expect(resolveActiveSubmenu(rootGroups, [])).toBeUndefined();
  });
});
