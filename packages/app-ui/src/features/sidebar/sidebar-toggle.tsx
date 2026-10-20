import { useAtom } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";

import { sidebarOpenAtom } from "./sidebar-state.ts";

export function SidebarToggle() {
  const [isOpen, setIsOpen] = useAtom(sidebarOpenAtom);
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
              setIsOpen(!isOpen);
            }}
          >
            <Icons.PanelLeft />
          </Button>
        }
      />
      <TooltipContent side="bottom">{label} [</TooltipContent>
    </Tooltip>
  );
}
