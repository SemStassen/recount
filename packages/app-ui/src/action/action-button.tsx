import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";

import { isActionPendingAtom } from "./action-runs.ts";
import { ActionTooltip } from "./action-tooltip.tsx";
import type { TooltipPositionProps } from "./action-tooltip.tsx";
import type { Action } from "./action.ts";
import { useRunAction } from "./use-run-action.ts";

interface ActionButtonProps<Subject> extends Omit<
  React.ComponentProps<typeof Button>,
  "children" | "onClick" | "type"
> {
  readonly action: Action<Subject>;
  readonly subject: Subject;
  readonly tooltip?: TooltipPositionProps | false | undefined;
}

export function ActionButton<Subject>({
  action,
  subject,
  tooltip,
  ...props
}: ActionButtonProps<Subject>) {
  const runAction = useRunAction();
  const isPending = useAtomValue(isActionPendingAtom(action.runKey(subject)));

  if (!runAction.isAvailable(action, subject)) {
    return null;
  }

  const label = action.label(subject);

  const button = (
    <Button
      {...props}
      aria-busy={isPending}
      onClick={() => {
        runAction.run(action, subject);
      }}
    >
      <action.icon />
      {label.short}
    </Button>
  );

  if (tooltip === false) {
    return button;
  }

  return (
    <ActionTooltip label={label.full} hotkey={action.hotkey} {...tooltip}>
      {button}
    </ActionTooltip>
  );
}
