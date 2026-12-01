import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";

import { isActionWorkingAtom } from "./action-runs.ts";
import type { Action } from "./action.ts";
import { useRunAction } from "./use-run-action.ts";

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
  const isWorking = useAtomValue(isActionWorkingAtom(action.runKey(subject)));

  if (!runAction.isAvailable(action, subject)) {
    return null;
  }

  return (
    <Button
      {...props}
      aria-busy={isWorking}
      onClick={() => {
        runAction.run(action, subject);
      }}
    >
      <action.icon />
      {action.label(subject).short}
    </Button>
  );
}
