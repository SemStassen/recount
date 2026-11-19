import { Button } from "@recount/ui/button";
import { useState } from "react";

import { useActionContext } from "#hooks/use-action-context.ts";
import type { Action } from "#lib/action.ts";

interface ActionButtonProps<Subject> extends Omit<
  React.ComponentProps<typeof Button>,
  "children" | "onClick" | "disabled"
> {
  action: Action<Subject>;
  subject: Subject;
}

/** Renders nothing when the action is not available for the subject. */
export function ActionButton<Subject>({
  action,
  subject,
  ...props
}: ActionButtonProps<Subject>) {
  const context = useActionContext();
  const [isPending, setIsPending] = useState(false);

  if (!action.isAvailable(subject, context)) {
    return null;
  }

  const run = async () => {
    setIsPending(true);

    try {
      await action.run(subject, context);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <Button
      {...props}
      disabled={isPending}
      onClick={() => {
        void run();
      }}
    >
      <action.icon />
      {action.label}
    </Button>
  );
}
