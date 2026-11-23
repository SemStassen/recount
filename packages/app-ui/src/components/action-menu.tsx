import { MenuItem } from "@recount/ui/menu";

import { useActionViewer } from "#hooks/use-action-viewer.ts";
import {
  useIsActionPending,
  useIsAnyActionPending,
} from "#hooks/use-is-action-pending.ts";
import { useRunAction } from "#hooks/use-run-action.ts";
import type { Action } from "#lib/action.ts";

import { RowMenu } from "./row-menu.tsx";

interface ActionMenuItemProps<Subject> {
  action: Action<Subject>;
  subject: Subject;
}

function ActionMenuItem<Subject>({
  action,
  subject,
}: ActionMenuItemProps<Subject>) {
  const runAction = useRunAction();
  const isPending = useIsActionPending(action, subject);

  return (
    <MenuItem
      disabled={isPending}
      onClick={() => {
        runAction(action, subject);
      }}
    >
      {action.label.short}
    </MenuItem>
  );
}

interface ActionMenuItemsProps<Subject> {
  actions: ReadonlyArray<Action<Subject>>;
  subject: Subject;
}

export function ActionMenuItems<Subject>({
  actions,
  subject,
}: ActionMenuItemsProps<Subject>) {
  const viewer = useActionViewer();

  return actions
    .filter((action) => action.isAvailable(subject, viewer))
    .map((action) => (
      <ActionMenuItem key={action.id} action={action} subject={subject} />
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
  const isPending = useIsAnyActionPending(actions, subject);

  if (!actions.some((action) => action.isAvailable(subject, viewer))) {
    return null;
  }

  return (
    <RowMenu label={label} isPending={isPending}>
      <ActionMenuItems actions={actions} subject={subject} />
    </RowMenu>
  );
}
