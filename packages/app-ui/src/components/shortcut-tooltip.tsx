import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";
import type { TooltipContentProps } from "@recount/ui/tooltip";
import type { Hotkey } from "@tanstack/react-hotkeys";

import { ShortcutKeys } from "./shortcut-keys.tsx";

export type TooltipPositionProps = Omit<TooltipContentProps, "children">;

export interface ShortcutTooltipOptions extends TooltipPositionProps {
  readonly label: React.ReactNode;
  readonly hotkey?: Hotkey | undefined;
}

interface ShortcutTooltipProps extends ShortcutTooltipOptions {
  readonly children: React.ReactElement;
}

export function ShortcutTooltip({
  label,
  hotkey,
  children,
  ...position
}: ShortcutTooltipProps) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent {...position}>
        {label}
        {hotkey !== undefined && (
          <ShortcutKeys hotkey={hotkey} variant="inverted" />
        )}
      </TooltipContent>
    </Tooltip>
  );
}
