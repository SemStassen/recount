import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";

import { actionRunPhaseAtom } from "#atoms/action-run.ts";
import { useRunAction } from "#hooks/use-run-action.ts";
import type { Action } from "#lib/action.ts";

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
  const runAction = useRunAction();
  const phase = useAtomValue(actionRunPhaseAtom(action.runKey(subject)));

  if (!runAction.isAvailable(action, subject)) {
    return null;
  }

  return (
    <Button
      {...props}
      aria-busy={phase === "working"}
      onClick={() => {
        runAction.run(action, subject);
      }}
    >
      <action.icon />
      {action.label(subject).short}
    </Button>
  );
}
