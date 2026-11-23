import { MenuItem } from "@recount/ui/menu";

import { useActionViewer } from "#hooks/use-action-viewer.ts";
import { useRunAction } from "#hooks/use-run-action.ts";
import type { Action } from "#lib/action.ts";

import { RowMenu } from "./row-menu.tsx";

interface ActionMenuItemsProps<Subject> {
  actions: ReadonlyArray<Action<Subject>>;
  subject: Subject;
}

export function ActionMenuItems<Subject>({
  actions,
  subject,
}: ActionMenuItemsProps<Subject>) {
  const viewer = useActionViewer();
  const runAction = useRunAction();

  return actions
    .filter((action) => action.isAvailable(subject, viewer))
    .map((action) => (
      <MenuItem
        key={action.id}
        onClick={() => {
          runAction(action.id, action.run(subject, viewer));
        }}
      >
        {action.label.short}
      </MenuItem>
    ));
}

interface ActionMenuProps<Subject> {
  label: string;
  actions: ReadonlyArray<Action<Subject>>;
  subject: Subject;
}

export function ActionMenu<Subject>({
  label,
  actions,
  subject,
}: ActionMenuProps<Subject>) {
  const viewer = useActionViewer();

  if (!actions.some((action) => action.isAvailable(subject, viewer))) {
    return null;
  }

  return (
    <RowMenu label={label}>
      <ActionMenuItems actions={actions} subject={subject} />
    </RowMenu>
  );
}
