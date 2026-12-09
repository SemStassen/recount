import { createElement } from "react";

import type { ActionRunner } from "#action/action-runner.tsx";
import { actionSections } from "#action/action-sections.ts";
import type { ActionSectionId } from "#action/action-sections.ts";
import type { Action } from "#action/action.ts";
import type { ActionRegistration } from "#action/registered-actions.ts";

import { toActionEntries } from "./command-menu-entry.tsx";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
} from "./command-menu-entry.tsx";

interface ComposeCommandMenuGroupsOptions {
  readonly registeredActions: ReadonlyArray<ActionRegistration>;
  readonly catalogue: Record<ActionSectionId, ReadonlyArray<Action<undefined>>>;
  readonly leadingEntries: Partial<
    Record<ActionSectionId, ReadonlyArray<CommandMenuEntry>>
  >;
  readonly actionRunner: ActionRunner;
}

export function composeCommandMenuGroups({
  registeredActions,
  catalogue,
  leadingEntries,
  actionRunner,
}: ComposeCommandMenuGroupsOptions): ReadonlyArray<CommandMenuEntryGroup> {
  const recordGroups = registeredActions
    .flatMap((registration) =>
      registration.kind === "record" ? [registration] : []
    )
    .toReversed()
    .map((registration): CommandMenuEntryGroup => {
      const id = `record:${registration.id}`;

      return {
        id,
        label: registration.title,
        items: toActionEntries(
          id,
          registration.title,
          registration.actions,
          actionRunner
        ),
      };
    });

  const sectionGroups = actionSections.map(
    (section): CommandMenuEntryGroup => ({
      id: `section:${section.id}`,
      label: section.label,
      items: [
        ...(leadingEntries[section.id] ?? []),
        ...toActionEntries(
          `section:${section.id}`,
          section.label,
          [
            ...catalogue[section.id],
            ...registeredActions.flatMap((registration) =>
              registration.kind === "section" &&
              registration.sectionId === section.id
                ? [registration.action]
                : []
            ),
          ],
          actionRunner
        ),
        ...registeredActions.flatMap(
          (registration): ReadonlyArray<CommandMenuEntry> => {
            if (
              registration.kind !== "submenu" ||
              registration.sectionId !== section.id
            ) {
              return [];
            }

            const { submenu } = registration;

            const items = toActionEntries(
              submenu.id,
              submenu.title,
              submenu.actions,
              actionRunner
            );

            if (items.length === 0) {
              return [];
            }

            return [
              {
                kind: "submenu",
                id: submenu.id,
                label: submenu.title,
                searchText: `${submenu.title} ${section.label}`,
                icon: createElement(submenu.icon),
                submenu: {
                  id: submenu.id,
                  title: submenu.title,
                  placeholder: `${submenu.title}…`,
                  groups: [{ id: submenu.id, label: submenu.title, items }],
                },
              },
            ];
          }
        ),
      ],
    })
  );

  return [...recordGroups, ...sectionGroups].filter(
    (group) => group.items.length > 0
  );
}
