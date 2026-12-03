import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";

import type { ActionRunner } from "../../src/action/action-runner.tsx";
import type { ActionSectionId } from "../../src/action/action-sections.ts";
import { bindAction, defineAction } from "../../src/action/action.ts";
import type { Action } from "../../src/action/action.ts";
import type { OnScreenRegistration } from "../../src/action/on-screen-actions.ts";
import type { CommandMenuEntry } from "../../src/features/command-menu/command-menu-entry.tsx";
import { composeCommandMenuGroups } from "../../src/features/command-menu/compose-command-menu-groups.ts";
import { ownerWorkspaceMember } from "../harness/action.ts";

const archiveRecordAction = defineAction({
  id: "record.archive",
  label: "Archive record",
  icon: Icons.Archive,
  isAvailable: () => true,
  run: () => Effect.void,
});

const createRecordAction = defineAction({
  id: "record.create",
  label: "New record",
  icon: Icons.Plus,
  isAvailable: () => true,
  run: () => Effect.void,
});

const deleteRecordAction = defineAction({
  id: "record.delete",
  label: "Delete record",
  icon: Icons.Delete,
  isAvailable: () => false,
  run: () => Effect.void,
});

const openPanelAction = defineAction({
  id: "panel.open",
  label: "Open panel",
  icon: Icons.PanelRight,
  isAvailable: () => true,
  run: () => Effect.void,
});

const actionRunner: ActionRunner = {
  isAvailable: (action, subject) =>
    action.isAvailable(subject, ownerWorkspaceMember),
  run: () => {},
};

const emptyCatalogue: Record<
  ActionSectionId,
  ReadonlyArray<Action<undefined>>
> = {
  navigation: [],
  workspace: [],
  project: [],
  client: [],
  activity: [],
  spend: [],
  help: [],
  account: [],
};

const goToReportsEntry: CommandMenuEntry = {
  kind: "run",
  id: "navigation:/reports",
  label: "Go to Reports",
  searchText: "Go to Reports Navigation",
  icon: null,
  run: () => {},
};

const recordRegistration = (
  id: string,
  title: string
): OnScreenRegistration => ({
  kind: "record",
  id,
  title,
  actions: [archiveRecordAction, deleteRecordAction],
});

const groupSummary = (
  onScreenActions: ReadonlyArray<OnScreenRegistration>,
  catalogue = emptyCatalogue
) =>
  composeCommandMenuGroups({
    onScreenActions,
    catalogue,
    leadingEntries: { navigation: [goToReportsEntry] },
    actionRunner,
  }).map((group) => ({
    id: group.id,
    label: group.label,
    items: group.items.map((entry) => entry.label),
  }));

describe(composeCommandMenuGroups, () => {
  it("keeps a record titled Navigation in its own group", () => {
    expect(
      groupSummary([
        recordRegistration("project:1", "Navigation"),
        {
          kind: "section",
          id: openPanelAction.id,
          sectionId: "navigation",
          action: openPanelAction,
        },
      ])
    ).toStrictEqual([
      {
        id: "record:project:1",
        label: "Navigation",
        items: ["Archive record"],
      },
      {
        id: "section:navigation",
        label: "Navigation",
        items: ["Go to Reports", "Open panel"],
      },
    ]);
  });

  it("lists the latest record first, then the sections in order with leading entries first", () => {
    expect(
      groupSummary(
        [
          recordRegistration("client:1", "Client"),
          recordRegistration("project:1", "Project"),
        ],
        {
          ...emptyCatalogue,
          navigation: [createRecordAction],
          help: [createRecordAction],
        }
      )
    ).toStrictEqual([
      { id: "record:project:1", label: "Project", items: ["Archive record"] },
      { id: "record:client:1", label: "Client", items: ["Archive record"] },
      {
        id: "section:navigation",
        label: "Navigation",
        items: ["Go to Reports", "New record"],
      },
      { id: "section:help", label: "Help", items: ["New record"] },
    ]);
  });

  it("drops an empty group", () => {
    expect(
      groupSummary([], { ...emptyCatalogue, account: [deleteRecordAction] })
    ).toStrictEqual([
      {
        id: "section:navigation",
        label: "Navigation",
        items: ["Go to Reports"],
      },
    ]);
  });

  it("gives distinct entry ids to one action bound twice with the same run key", () => {
    const changeRecordStatusAction = defineAction<{
      readonly recordId: string;
      readonly status: "open" | "done";
    }>({
      id: "record-status.change",
      label: ({ status }) => `Mark as ${status}`,
      icon: Icons.Check,
      runKey: ({ recordId }) => recordId,
      isAvailable: () => true,
      run: () => Effect.void,
    });

    const boundActions = [
      bindAction(changeRecordStatusAction, { recordId: "1", status: "open" }),
      bindAction(changeRecordStatusAction, { recordId: "1", status: "done" }),
    ];

    const groups = composeCommandMenuGroups({
      onScreenActions: [
        {
          kind: "record",
          id: "record:1",
          title: "Record",
          actions: boundActions,
        },
      ],
      leadingEntries: {},
      catalogue: emptyCatalogue,
      actionRunner,
    });

    expect(
      boundActions.map((action) => action.runKey(undefined))
    ).toStrictEqual(["record-status.change:1", "record-status.change:1"]);
    expect(groups[0]?.items.map((item) => item.id)).toStrictEqual([
      "record:record:1:record-status.change:0",
      "record:record:1:record-status.change:1",
    ]);
  });
});
