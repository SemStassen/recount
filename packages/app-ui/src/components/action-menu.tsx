import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";

import {
  actionRunPhaseAtom,
  isAnyActionWorkingAtom,
} from "#atoms/action-run.ts";
import { useRunAction } from "#hooks/use-run-action.ts";
import type { Action } from "#lib/action.ts";

interface ActionMenuItemProps<Subject> {
  action: Action<Subject>;
  subject: Subject;
}

function ActionMenuItem<Subject>({
  action,
  subject,
}: ActionMenuItemProps<Subject>) {
  const runAction = useRunAction();
  const phase = useAtomValue(actionRunPhaseAtom(action.runKey(subject)));

  return (
    <MenuItem
      disabled={phase === "working"}
      onClick={() => {
        runAction.run(action, subject);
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

export function ActionMenuItems<Subject>({
  actions,
  subject,
}: ActionMenuItemsProps<Subject>) {
  const runAction = useRunAction();

  return actions
    .filter((action) => runAction.isAvailable(action, subject))
    .map((action) => (
      <ActionMenuItem
        key={action.runKey(subject)}
        action={action}
        subject={subject}
      />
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
  const runAction = useRunAction();

  const isPending = useAtomValue(
    isAnyActionWorkingAtom(
      actions.map((action) => action.runKey(subject)).join("\0")
    )
  );

  if (!actions.some((action) => runAction.isAvailable(action, subject))) {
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
