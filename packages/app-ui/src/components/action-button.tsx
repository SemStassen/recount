import { Button } from "@recount/ui/button";

import { useActionViewer } from "#hooks/use-action-viewer.ts";
import { useIsActionPending } from "#hooks/use-is-action-pending.ts";
import { useRunAction } from "#hooks/use-run-action.ts";
import type { Action } from "#lib/action.ts";

import { PendingLabel } from "./pending-label.tsx";

interface ActionButtonProps<Subject> extends Omit<
  React.ComponentProps<typeof Button>,
  "children" | "onClick" | "type"
> {
  action: Action<Subject>;
  subject: Subject;
}

export function ActionButton<Subject>({
  action,
  subject,
  ...props
}: ActionButtonProps<Subject>) {
  const viewer = useActionViewer();
  const runAction = useRunAction();
  const isPending = useIsActionPending(action, subject);

  if (!action.isAvailable(subject, viewer)) {
    return null;
  }

  return (
    <Button
      {...props}
      aria-busy={isPending}
      onClick={() => {
        runAction(action, subject);
      }}
    >
      <PendingLabel isPending={isPending}>
        <action.icon />
        {action.label.short}
      </PendingLabel>
    </Button>
  );
}
