import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";

import { useActionContext } from "#hooks/use-action-context.ts";
import { bindAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";

import { startAction } from "./confirm-action-dialog.tsx";

interface ActionMenuProps<Subject> {
  /** The trigger's accessible name, such as "Actions for Website redesign". */
  label: string;
  actions: ReadonlyArray<Action<Subject>>;
  subject: Subject;
  /** Items that are not one verb, such as a role picker. They come first. */
  children?: React.ReactElement | null;
}

// Rows are links, so a click in the menu must not open the row.
const stopRowClick = (event: React.MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

/** The subject's actions behind a "more" button. Renders nothing when it would be empty. */
export function ActionMenu<Subject>({
  label,
  actions,
  subject,
  children,
}: ActionMenuProps<Subject>) {
  const context = useActionContext();

  const availableActions = actions.filter((action) =>
    action.isAvailable(subject, context)
  );

  if (availableActions.length === 0 && (children ?? null) === null) {
    return null;
  }

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={label}
            onClick={stopRowClick}
          >
            <Icons.DotsVertical aria-hidden="true" />
          </Button>
        }
      />
      <MenuContent align="end" onClick={stopRowClick}>
        {children}
        {availableActions.map((action) => (
          <MenuItem
            key={action.label}
            onClick={() => {
              void startAction(bindAction(action, subject), context);
            }}
          >
            {action.label}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
