import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";
import type { TooltipContentProps } from "@recount/ui/tooltip";
import type { Hotkey } from "@tanstack/react-hotkeys";

import { ShortcutKeys } from "#components/shortcut-keys.tsx";

export type TooltipPositionProps = Omit<TooltipContentProps, "children">;

interface ActionTooltipProps extends TooltipPositionProps {
  readonly label: React.ReactNode;
  readonly hotkey?: Hotkey | undefined;
  readonly children: React.ReactElement;
}

export function ActionTooltip({
  label,
  hotkey,
  children,
  ...position
}: ActionTooltipProps) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent {...position}>
        {label}
        {hotkey !== undefined && (
          <ShortcutKeys hotkey={hotkey} variant="tooltip" />
        )}
      </TooltipContent>
    </Tooltip>
  );
}
