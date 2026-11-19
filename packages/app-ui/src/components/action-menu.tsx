import { MenuItem } from "@recount/ui/menu";

import { useActionContext } from "#hooks/use-action-context.ts";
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
  const context = useActionContext();

  return actions
    .filter((action) => action.isAvailable(subject, context))
    .map((action) => (
      <MenuItem
        key={action.id}
        onClick={() => {
          void action.run(subject, context);
        }}
      >
        {action.label}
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
  const context = useActionContext();

  if (!actions.some((action) => action.isAvailable(subject, context))) {
    return null;
  }

  return (
    <RowMenu label={label}>
      <ActionMenuItems actions={actions} subject={subject} />
    </RowMenu>
  );
}
