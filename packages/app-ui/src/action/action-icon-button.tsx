import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Spinner } from "@recount/ui/spinner";

import { ShortcutTooltip } from "#components/shortcut-tooltip.tsx";
import type { TooltipPositionProps } from "#components/shortcut-tooltip.tsx";

import { useActionRunner } from "./action-runner.tsx";
import type { Action } from "./action.ts";
import { isActionPendingAtom } from "./pending-action-runs.ts";

interface ActionIconButtonProps<Subject> extends Omit<
  React.ComponentProps<typeof Button>,
  "aria-label" | "children" | "onClick" | "size" | "type"
> {
  readonly action: Action<Subject>;
  readonly subject: Subject;
  readonly tooltip?: TooltipPositionProps | undefined;
}

export function ActionIconButton<Subject>({
  action,
  subject,
  tooltip,
  ...props
}: ActionIconButtonProps<Subject>) {
  const actionRunner = useActionRunner();
  const isPending = useAtomValue(isActionPendingAtom(action.runKey(subject)));

  if (!actionRunner.isAvailable(action, subject)) {
    return null;
  }

  const label = action.label(subject);

  return (
    <ShortcutTooltip label={label.full} hotkey={action.hotkey} {...tooltip}>
      <Button
        {...props}
        size="icon-sm"
        aria-label={label.full}
        aria-busy={isPending}
        onClick={() => {
          actionRunner.run(action, subject);
        }}
      >
        {isPending ? <Spinner size="sm" /> : <action.icon />}
      </Button>
    </ShortcutTooltip>
  );
}
