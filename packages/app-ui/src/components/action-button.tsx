import { Button } from "@recount/ui/button";
import { useState } from "react";

import { useActionContext } from "#hooks/use-action-context.ts";
import { bindAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";

import { startAction } from "./confirm-action-dialog.tsx";

interface ActionButtonProps<Subject> {
  action: Action<Subject>;
  subject: Subject;
  variant?: NonNullable<React.ComponentProps<typeof Button>["variant"]>;
}

/** Renders nothing when the action is not available for the subject. */
export function ActionButton<Subject>({
  action,
  subject,
  variant = "primary",
}: ActionButtonProps<Subject>) {
  const context = useActionContext();
  const [isPending, setIsPending] = useState(false);

  if (!action.isAvailable(subject, context)) {
    return null;
  }

  const run = async () => {
    setIsPending(true);
    await startAction(bindAction(action, subject), context);
    setIsPending(false);
  };

  return (
    <Button
      variant={variant}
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

interface ActionButtonsProps<Subject> {
  actions: ReadonlyArray<Action<Subject>>;
  subject: Subject;
}

/** The actions of a page's subject, as ghost buttons in its header. */
export function ActionButtons<Subject>({
  actions,
  subject,
}: ActionButtonsProps<Subject>) {
  return actions.map((action) => (
    <ActionButton
      key={action.label}
      action={action}
      subject={subject}
      variant="ghost"
    />
  ));
}
