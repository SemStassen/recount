import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuTrigger } from "@recount/ui/menu";

import { PendingLabel } from "./pending-label.tsx";

interface RowMenuProps {
  label: string;
  isPending?: boolean;
  children: React.ReactNode;
}

const stopRowClick = (event: React.MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

export function RowMenu({ label, isPending = false, children }: RowMenuProps) {
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={label}
            aria-busy={isPending}
            onClick={stopRowClick}
          >
            <PendingLabel isPending={isPending}>
              <Icons.DotsVertical aria-hidden="true" />
            </PendingLabel>
          </Button>
        }
      />
      <MenuContent align="end" onClick={stopRowClick}>
        {children}
      </MenuContent>
    </Menu>
  );
}
