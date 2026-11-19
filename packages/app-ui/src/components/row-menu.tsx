import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuTrigger } from "@recount/ui/menu";

interface RowMenuProps {
  /** The trigger's accessible name, such as "Actions for Website redesign". */
  label: string;
  children: React.ReactNode;
}

// Rows are links, so a click in the menu must not open the row.
const stopRowClick = (event: React.MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

/** A row's "more" button and the menu it opens. The caller supplies the items. */
export function RowMenu({ label, children }: RowMenuProps) {
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={label}
            onClick={stopRowClick}
          >
            <Icons.DotsVertical aria-hidden="true" />
          </Button>
        }
      />
      <MenuContent align="end" onClick={stopRowClick}>
        {children}
      </MenuContent>
    </Menu>
  );
}
