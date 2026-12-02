import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { Spinner } from "@recount/ui/spinner";
import * as stylex from "@stylexjs/stylex";

import { useRunAction } from "./action-provider.tsx";
import { isActionPendingAtom, isAnyActionPendingAtom } from "./action-runs.ts";
import { ActionShortcut } from "./action-shortcut.tsx";
import type { Action } from "./action.ts";

const styles = stylex.create({
  shortcut: {
    marginInlineStart: "auto",
  },
});

interface ActionMenuItemProps<Subject> {
  action: Action<Subject>;
  subject: Subject;
}

function ActionMenuItem<Subject>({
  action,
  subject,
}: ActionMenuItemProps<Subject>) {
  const runAction = useRunAction();
  const isPending = useAtomValue(isActionPendingAtom(action.runKey(subject)));

  return (
    <MenuItem
      disabled={isPending}
      onClick={() => {
        runAction.run(action, subject);
      }}
    >
      {action.label(subject).short}
      {action.hotkey !== undefined && (
        <ActionShortcut
          hotkey={action.hotkey}
          variant="menu"
          xstyle={styles.shortcut}
        />
      )}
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
    isAnyActionPendingAtom(actions.map((action) => action.runKey(subject)))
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
            {isPending ? (
              <Spinner size="sm" />
            ) : (
              <Icons.DotsVertical aria-hidden="true" />
            )}
          </Button>
        }
      />
      <MenuContent align="end" onClick={stopRowClick}>
        <ActionMenuItems actions={actions} subject={subject} />
      </MenuContent>
    </Menu>
  );
}
