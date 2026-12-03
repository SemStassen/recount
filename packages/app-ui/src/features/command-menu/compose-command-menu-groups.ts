import type { ActionRunner } from "#action/action-runner.tsx";
import { actionSections } from "#action/action-sections.ts";
import type { ActionSectionId } from "#action/action-sections.ts";
import type { Action } from "#action/action.ts";
import type { OnScreenRegistration } from "#action/on-screen-actions.ts";

import { toActionEntries } from "./command-menu-entry.tsx";
import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
} from "./command-menu-entry.tsx";

interface ComposeCommandMenuGroupsOptions {
  readonly onScreenActions: ReadonlyArray<OnScreenRegistration>;
  readonly catalogue: Record<ActionSectionId, ReadonlyArray<Action<undefined>>>;
  readonly leadingEntries: Partial<
    Record<ActionSectionId, ReadonlyArray<CommandMenuEntry>>
  >;
  readonly actionRunner: ActionRunner;
}

export function composeCommandMenuGroups({
  onScreenActions,
  catalogue,
  leadingEntries,
  actionRunner,
}: ComposeCommandMenuGroupsOptions): ReadonlyArray<CommandMenuEntryGroup> {
  const recordGroups = onScreenActions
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
            ...onScreenActions.flatMap((registration) =>
              registration.kind === "section" &&
              registration.sectionId === section.id
                ? [registration.action]
                : []
            ),
          ],
          actionRunner
        ),
      ],
    })
  );

  return [...recordGroups, ...sectionGroups].filter(
    (group) => group.items.length > 0
  );
}
