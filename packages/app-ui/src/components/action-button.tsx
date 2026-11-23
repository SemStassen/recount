import { Button } from "@recount/ui/button";

import { useActionViewer } from "#hooks/use-action-viewer.ts";
import { useRunAction } from "#hooks/use-run-action.ts";
import type { Action } from "#lib/action.ts";

interface ActionButtonProps<Subject> extends Omit<
  React.ComponentProps<typeof Button>,
  "children" | "onClick"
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

  if (!action.isAvailable(subject, viewer)) {
    return null;
  }

  return (
    <Button
      {...props}
      onClick={() => {
        runAction(action.id, action.run(subject, viewer));
      }}
    >
      <action.icon />
      {action.label.short}
    </Button>
  );
}
