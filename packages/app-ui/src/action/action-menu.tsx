import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";

import { useActionRunner } from "./action-runner.tsx";
import { toActionListItems } from "./action.ts";
import type { Action } from "./action.ts";
import { isAnyActionPendingAtom } from "./pending-action-runs.ts";

interface ActionMenuItemProps<Subject> {
  action: Action<Subject>;
  subject: Subject;
}

export function ActionMenuItem<Subject>({
  action,
  subject,
}: ActionMenuItemProps<Subject>) {
  const actionRunner = useActionRunner();

  if (!actionRunner.isAvailable(action, subject)) {
    return null;
  }

  return (
    <MenuItem
      onClick={() => {
        actionRunner.run(action, subject);
      }}
    >
      {action.label(subject).short}
    </MenuItem>
  );
}

interface ActionMenuItemsProps<Subject> {
  actions: ReadonlyArray<Action<Subject>>;
  subject: Subject;
}

function ActionMenuItems<Subject>({
  actions,
  subject,
}: ActionMenuItemsProps<Subject>) {
  return toActionListItems(actions).map(({ key, action }) => (
    <ActionMenuItem key={key} action={action} subject={subject} />
  ));
}

interface ActionMenuProps<Subject> {
  label: string;
  actions: ReadonlyArray<Action<Subject>>;
  subject: Subject;
}

const stopRowClick = (event: React.MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

export function ActionMenu<Subject>({
  label,
  actions,
  subject,
}: ActionMenuProps<Subject>) {
  const actionRunner = useActionRunner();

  const isPending = useAtomValue(
    isAnyActionPendingAtom(actions.map((action) => action.runKey(subject)))
  );

  if (!actions.some((action) => actionRunner.isAvailable(action, subject))) {
    return null;
  }

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={label}
            aria-busy={isPending}
            onClick={stopRowClick}
          >
            <Icons.DotsVertical aria-hidden="true" />
          </Button>
        }
      />
      <MenuContent align="end" onClick={stopRowClick}>
        <ActionMenuItems actions={actions} subject={subject} />
      </MenuContent>
    </Menu>
  );
}
