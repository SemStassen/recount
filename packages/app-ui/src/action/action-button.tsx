import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";
import type { TooltipContentProps } from "@recount/ui/tooltip";

import { isActionPendingAtom } from "./action-runs.ts";
import { ActionShortcut } from "./action-shortcut.tsx";
import type { Action } from "./action.ts";
import { useRunAction } from "./use-run-action.ts";

type TooltipPositionProps = Pick<
  TooltipContentProps,
  "align" | "alignOffset" | "side" | "sideOffset"
>;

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
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent {...tooltip}>
        {label.full}
        {action.hotkey !== undefined && (
          <ActionShortcut hotkey={action.hotkey} variant="tooltip" />
        )}
      </TooltipContent>
    </Tooltip>
  );
}
