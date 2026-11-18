import { useAtomValue } from "@effect/atom-react";
import type { WorkspaceId } from "@recount/kernel";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { Effect, Option } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";
import type { ReactNode } from "react";

import { useActionContext } from "#hooks/use-action-context.ts";
import { actionScopesAtom } from "#hooks/use-action-scope.ts";
import { useWorkspacePages } from "#hooks/use-workspace-pages.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";
import type { ActionContext, ActionSurface, BoundAction } from "#lib/action.ts";

import { commandMenuContributions } from "./contributions.ts";

/** One thing a person can do from the command menu, and from its shortcut when it has one. */
export interface CommandMenuEntry {
  readonly id: string;
  readonly label: string;
  /** What a search matches: the label, plus the group and keywords for actions. */
  readonly searchText: string;
  readonly icon: ReactNode;
  readonly hotkey?: Hotkey | undefined;
  /** Muted text after the label, such as "Archived". */
  readonly detail?: string | undefined;
  readonly run: (surface: ActionSurface) => void;
}

export interface CommandMenuEntryGroup {
  readonly value: string;
  readonly items: ReadonlyArray<CommandMenuEntry>;
}

/** The available actions, as entries with ids unique within `group`. */
function toEntries(
  group: string,
  actions: ReadonlyArray<BoundAction>,
  context: ActionContext
): ReadonlyArray<CommandMenuEntry> {
  return actions.flatMap((action) => {
    if (!action.isAvailable(context)) {
      return [];
    }

    return [
      {
        id: `${group}:${action.id}`,
        label: action.label,
        searchText: [action.label, group, ...action.keywords].join(" "),
        icon: <action.icon />,
        hotkey: action.hotkey,
        run: (surface) => {
          void action.run(context, surface);
        },
      },
    ];
  });
}

/**
 * The actions of the subjects on screen, newest first, then Go to and Create. Always mounted,
 * because their shortcuts work while the menu is closed.
 */
export function useActionEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const pages = useWorkspacePages();
  const context = useActionContext();
  const scopes = useAtomValue(actionScopesAtom);

  const onScreen = scopes.toReversed().map((scope) => ({
    value: scope.title,
    items: toEntries(scope.title, scope.actions, context),
  }));

  const goTo: ReadonlyArray<CommandMenuEntry> = pages.map((page) => ({
    id: `go-to:${page.to}`,
    label: `Go to ${page.label}`,
    searchText: `Go to ${page.label}`,
    icon: <page.icon />,
    hotkey: page.hotkey,
    run: () => {
      void context.navigate({ to: page.to });
    },
  }));

  const create = toEntries(
    "Create",
    commandMenuContributions.flatMap((contribution) => contribution.actions),
    context
  );

  return withoutShadowedHotkeys(
    [
      ...onScreen,
      { value: "Go to", items: goTo },
      { value: "Create", items: create },
    ].filter((group) => group.items.length > 0)
  );
}

/**
 * One entry per key, the first: groups come innermost scope first, so the open record's Delete
 * wins over an outer one. A shadowed entry still runs from the menu, without printing a key that
 * would run something else.
 */
function withoutShadowedHotkeys(
  groups: ReadonlyArray<CommandMenuEntryGroup>
): ReadonlyArray<CommandMenuEntryGroup> {
  const taken = new Set<string>();

  return groups.map((group) => ({
    value: group.value,
    items: group.items.map((entry) => {
      if (entry.hotkey === undefined) {
        return entry;
      }

      const key = [entry.hotkey].flat().join(" ");

      if (taken.has(key)) {
        return { ...entry, hotkey: undefined };
      }

      taken.add(key);

      return entry;
    }),
  }));
}

const recordSources = commandMenuContributions.flatMap(({ records }) =>
  records === undefined ? [] : [records]
);

const recordGroupsQuery = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make(
    Effect.fnUntraced(function* (get) {
      return yield* Effect.forEach(
        recordSources,
        (source) =>
          source
            .load(get, workspaceId)
            .pipe(Effect.map((records) => ({ source, records }))),
        { concurrency: recordSources.length }
      );
    })
  )
);

/** Records by name, for a typed search. Read only while the menu is open. */
export function useRecordEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const context = useActionContext();

  // Not suspense: the menu opens at once and records join the list when they arrive.
  const groups = Option.getOrElse(
    AsyncResult.value(useWorkspaceAtomValue(recordGroupsQuery)),
    () => []
  );

  return groups.flatMap(({ source, records }) => {
    if (!source.isAvailable(context)) {
      return [];
    }

    return [
      {
        value: source.group,
        items: records.map((record) => ({
          id: record.id,
          label: record.label,
          searchText: record.label,
          icon: record.icon,
          detail: record.detail,
          run: () => {
            record.open(context);
          },
        })),
      },
    ];
  });
}
