import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Spinner } from "@recount/ui/spinner";

import { ShortcutTooltip } from "#components/shortcut-tooltip.tsx";
import type { TooltipPositionProps } from "#components/shortcut-tooltip.tsx";

import { useActionRunner } from "./action-runner.tsx";
import { isActionPendingAtom } from "./action-runs.ts";
import type { Action } from "./action.ts";

interface ActionButtonProps<Subject> extends Omit<
  React.ComponentProps<typeof Button>,
  "children" | "onClick" | "type"
> {
  readonly action: Action<Subject>;
  readonly subject: Subject;
  readonly tooltip?: TooltipPositionProps | undefined;
}

export function ActionButton<Subject>({
  action,
  subject,
  size,
  tooltip,
  ...props
}: ActionButtonProps<Subject>) {
  const actionRunner = useActionRunner();
  const isPending = useAtomValue(isActionPendingAtom(action.runKey(subject)));

  if (!actionRunner.isAvailable(action, subject)) {
    return null;
  }

  const label = action.label(subject);
  const isIconOnly = size === "icon-sm";

  return (
    <ShortcutTooltip label={label.full} hotkey={action.hotkey} {...tooltip}>
      <Button
        {...props}
        {...(size === undefined ? {} : { size })}
        aria-label={isIconOnly ? label.full : props["aria-label"]}
        aria-busy={isPending}
        onClick={() => {
          actionRunner.run(action, subject);
        }}
      >
        {isPending ? <Spinner size="sm" /> : <action.icon />}
        {isIconOnly ? null : label.short}
      </Button>
    </ShortcutTooltip>
  );
}
