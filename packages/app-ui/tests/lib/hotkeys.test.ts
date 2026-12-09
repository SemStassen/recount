import type { Hotkey } from "@tanstack/react-hotkeys";
import { Predicate } from "effect";
import { describe, expect, it } from "vite-plus/test";

import type { Action } from "../../src/action/action.ts";
import {
  closeNavigationSidebarAction,
  openNavigationSidebarAction,
} from "../../src/components/app-shell/navigation-sidebar-actions.ts";
import { commandMenuCatalogue } from "../../src/features/command-menu/command-menu-catalogue.ts";
import {
  closeProjectPropertiesPanelAction,
  openProjectPropertiesPanelAction,
} from "../../src/features/project/project-properties-panel-actions.ts";
import {
  showCalendarDayViewAction,
  showCalendarWeekViewAction,
} from "../../src/features/time-entry/calendar/calendar-view-actions.ts";
import { hotkeys } from "../../src/lib/hotkeys.ts";

const actionsOnNothing: ReadonlyArray<Action<undefined>> = [
  ...Object.values(commandMenuCatalogue).flat(),
  openNavigationSidebarAction,
  closeNavigationSidebarAction,
  openProjectPropertiesPanelAction,
  closeProjectPropertiesPanelAction,
  showCalendarDayViewAction,
  showCalendarWeekViewAction,
];

const toSteps = (hotkey: Hotkey): ReadonlyArray<string> =>
  (Predicate.isString(hotkey) ? [hotkey] : hotkey).map((step) =>
    step.toUpperCase()
  );

const isPrefixOf = (
  prefix: ReadonlyArray<string>,
  steps: ReadonlyArray<string>
) =>
  prefix.length <= steps.length &&
  prefix.every((step, index) => steps[index] === step);

const namedShortcuts = Object.entries(hotkeys).map(([name, hotkey]) => ({
  name,
  steps: toSteps(hotkey),
}));

describe("keyboard shortcuts", () => {
  it("takes every action shortcut from the hotkeys table", () => {
    const tableSteps = new Set(
      namedShortcuts.map(({ steps }) => steps.join(" "))
    );

    const actionSteps = actionsOnNothing.flatMap((action) =>
      action.hotkey === undefined ? [] : [toSteps(action.hotkey).join(" ")]
    );

    expect(actionSteps.filter((steps) => !tableSteps.has(steps))).toStrictEqual(
      []
    );
  });

  it("gives every shortcut one meaning, and none starts another", () => {
    const clashes = namedShortcuts.flatMap((shortcut) =>
      namedShortcuts.flatMap((other) =>
        other.name !== shortcut.name && isPrefixOf(shortcut.steps, other.steps)
          ? [`${shortcut.name} starts ${other.name}`]
          : []
      )
    );

    expect(clashes).toStrictEqual([]);
  });

  it("leaves shortcuts that start with G to pages", () => {
    const startingWithG = namedShortcuts.flatMap(({ name, steps }) =>
      steps[0] === "G" ? [name] : []
    );

    expect(startingWithG).toStrictEqual([
      "goToTimeEntries",
      "goToReports",
      "goToProjects",
      "goToClients",
      "goToActivities",
      "goToSpend",
    ]);
  });
});
