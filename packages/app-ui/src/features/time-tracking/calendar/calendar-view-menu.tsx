import { useAtom } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@recount/ui/menu";

import { calendarSelectionAtom } from "./calendar-state.ts";
import type { CalendarView } from "./layout/calendar-time-scale.ts";

export function CalendarViewMenu() {
  const [{ view }, setSelection] = useAtom(calendarSelectionAtom);

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button variant="ghost" aria-label="Calendar view">
            <Icons.DotsVertical />
          </Button>
        }
      />
      <MenuContent align="end">
        <MenuRadioGroup
          value={view}
          onValueChange={(nextView: CalendarView) => {
            setSelection((current) => ({ ...current, view: nextView }));
          }}
        >
          <MenuRadioItem value="day" closeOnClick={true}>
            Day view
          </MenuRadioItem>
          <MenuRadioItem value="week" closeOnClick={true}>
            Week view
          </MenuRadioItem>
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
