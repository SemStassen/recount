import type { Button } from "@recount/ui/button";

import { ActionButton } from "./action-button.tsx";
import type { Action } from "./action.ts";
import { usePageActions } from "./use-page-actions.ts";

interface PageActionsProps<Subject> {
  readonly id: string;
  readonly title: string;
  readonly actions: ReadonlyArray<Action<Subject>>;
  readonly subject: Subject;
  readonly variant?: React.ComponentProps<typeof Button>["variant"] | undefined;
}

export function PageActions<Subject>({
  id,
  title,
  actions,
  subject,
  variant,
}: PageActionsProps<Subject>) {
  usePageActions({ id, title, actions, subject });

  return actions.map((action) => (
    <ActionButton
      key={action.id}
      action={action}
      subject={subject}
      {...(variant === undefined ? {} : { variant })}
    />
  ));
}
