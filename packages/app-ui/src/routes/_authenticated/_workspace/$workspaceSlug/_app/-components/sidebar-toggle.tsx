import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";

interface SidebarToggleProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
}

export function SidebarToggle({ isOpen, onOpenChange }: SidebarToggleProps) {
  const label = isOpen ? "Close sidebar" : "Open sidebar";

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            onClick={() => {
              onOpenChange(!isOpen);
            }}
          >
            <Icons.PanelLeft />
          </Button>
        }
      />
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
