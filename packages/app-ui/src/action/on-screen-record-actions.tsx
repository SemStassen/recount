import type { Button } from "@recount/ui/button";

import { ActionButton } from "./action-button.tsx";
import { toActionListItems } from "./action.ts";
import { useOnScreenRecordActions } from "./on-screen-actions.ts";
import type { UseOnScreenRecordActionsOptions } from "./on-screen-actions.ts";

interface OnScreenRecordActionsProps<
  Subject,
> extends UseOnScreenRecordActionsOptions<Subject> {
  readonly variant?: React.ComponentProps<typeof Button>["variant"] | undefined;
}

export function OnScreenRecordActions<Subject>({
  id,
  title,
  actions,
  subject,
  variant,
}: OnScreenRecordActionsProps<Subject>) {
  useOnScreenRecordActions({ id, title, actions, subject });

  return toActionListItems(actions).map(({ key, action }) => (
    <ActionButton
      key={key}
      action={action}
      subject={subject}
      variant={variant}
    />
  ));
}
