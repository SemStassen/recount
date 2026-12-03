import type { Button } from "@recount/ui/button";

import { ActionButton } from "./action-button.tsx";
import { toActionListItems } from "./action.ts";
import { useRegisterRecordActions } from "./registered-actions.ts";
import type { UseRegisterRecordActionsOptions } from "./registered-actions.ts";

interface RecordActionsProps<
  Subject,
> extends UseRegisterRecordActionsOptions<Subject> {
  readonly variant?: React.ComponentProps<typeof Button>["variant"] | undefined;
}

export function RecordActions<Subject>({
  id,
  title,
  actions,
  subject,
  variant,
}: RecordActionsProps<Subject>) {
  useRegisterRecordActions({ id, title, actions, subject });

  return toActionListItems(actions).map(({ key, action }) => (
    <ActionButton
      key={key}
      action={action}
      subject={subject}
      variant={variant}
    />
  ));
}
